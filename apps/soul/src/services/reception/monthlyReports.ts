import { accounts, customerQuestionEvents, customers, monthlyReports, tickets, type DbClient } from "@ugo/db";
import { monthlyReport, previousMonth, type MonthlyReport, type QuestionEvent } from "@ugo/memory";
import { and, eq, gte, lte } from "drizzle-orm";
import { monthInZone } from "./approvedAnswer.js";

/**
 * Il resoconto mensile (UGOMKT-23, ADR-143): dagli eventi di un cliente al conto del mese. Il conto vero è
 * `monthlyReport` (pura, in `@ugo/memory`); qui si porta il database dentro e si scrive la riga (solo numeri).
 *
 * «Chiusa da sola» = risposta con fonte valida e **nessun ticket dello stesso cliente entro `TICKET_WINDOW_DAYS`**.
 * La finestra è un valore **proposto**, non misurato: va rimisurato coi primi pilota.
 */
export const TICKET_WINDOW_DAYS = 3;
const DAY_MS = 86_400_000;

function monthBounds(month: string): { from: Date; to: Date } {
  const [y, m] = month.split("-").map(Number);
  if (y === undefined || m === undefined) throw new Error("mese non valido");
  return { from: new Date(Date.UTC(y, m - 1, 1) - DAY_MS), to: new Date(Date.UTC(y, m, 1) + (TICKET_WINDOW_DAYS + 1) * DAY_MS) };
}

/** Il resoconto di UN cliente per UN mese, scritto (idempotente: un mese si può rigenerare). */
export async function generateCustomerReport(
  db: DbClient,
  accountId: string,
  customerId: string,
  month: string,
): Promise<MonthlyReport> {
  const events = await db
    .select({ at: customerQuestionEvents.at, outcome: customerQuestionEvents.outcome })
    .from(customerQuestionEvents)
    .where(
      and(
        eq(customerQuestionEvents.accountId, accountId),
        eq(customerQuestionEvents.customerId, customerId),
        eq(customerQuestionEvents.month, month),
      ),
    );
  const { from, to } = monthBounds(month);
  const ticketTimes = (
    await db
      .select({ at: tickets.createdAt })
      .from(tickets)
      .where(and(eq(tickets.customerId, customerId), gte(tickets.createdAt, from), lte(tickets.createdAt, to)))
  ).map((row) => row.at.getTime());
  const asEvents: QuestionEvent[] = events.map((event) => ({
    month,
    outcome: event.outcome as QuestionEvent["outcome"],
    followedByTicket: ticketTimes.some(
      (time) => time >= event.at.getTime() && time <= event.at.getTime() + TICKET_WINDOW_DAYS * DAY_MS,
    ),
  }));
  const report = monthlyReport(asEvents, month);
  await db
    .insert(monthlyReports)
    .values({
      accountId,
      customerId,
      month,
      received: report.received,
      closedAlone: report.closedAlone,
      answeredThenTicket: report.answeredThenTicket,
      handedToPerson: report.handedToPerson,
      blockedSensitive: report.blockedSensitive,
    })
    .onConflictDoUpdate({
      target: [monthlyReports.customerId, monthlyReports.month],
      set: {
        received: report.received,
        closedAlone: report.closedAlone,
        answeredThenTicket: report.answeredThenTicket,
        handedToPerson: report.handedToPerson,
        blockedSensitive: report.blockedSensitive,
        generatedAt: new Date(),
      },
    });
  return report;
}

/**
 * Il giro automatico: per ogni casa, il **mese scorso** (nel suo fuso) per ogni cliente in modalità impresa. Chi lo chiama
 * lo ripete quando vuole: è idempotente, e un mese chiuso non cambia (un errore di calcolo, rigenerandolo, si corregge).
 */
export async function generateReportsForAllHouses(
  ownerDb: DbClient,
  dbFor: (accountId: string) => DbClient,
  now: Date,
): Promise<number> {
  const houses = await ownerDb.select({ id: accounts.id, timezone: accounts.timezone }).from(accounts);
  let written = 0;
  for (const house of houses) {
    const db = dbFor(house.id);
    const month = previousMonth(monthInZone(house.timezone, now));
    const rows = await db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.accountId, house.id), eq(customers.answerMode, "approved_only")));
    for (const row of rows) {
      await generateCustomerReport(db, house.id, row.id, month);
      written += 1;
    }
  }
  return written;
}
