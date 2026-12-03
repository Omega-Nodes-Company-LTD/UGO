import { accounts, budgetLedger, exchangeRates, subscriptionPlans, withOperator, type DbClient } from "@ugo/db";
import {
  convertDaily,
  daysInMonth,
  houseMargin,
  monthOf,
  previousMonth,
  type DailyConversion,
  type HouseMargin,
  type RatePoint,
  type SubscriptionStatus,
} from "@ugo/memory";
import { and, asc, eq, sql } from "drizzle-orm";
import { latestRate, type StoredRate } from "./exchangeRate.js";
import { collectedByMonth } from "./receipts.js";

/**
 * Il margine di UNA casa, per l'operatore (UGOMKT-7, ADR-135/136). Solo lettura.
 *
 * Mostra due mesi: l'**ultimo mese completo** (il numero da guardare) e il **mese in corso**, che si confronta **alla
 * pari**: il prezzo si proporziona ai giorni trascorsi e non si estrapola niente (ADR-136).
 *
 * Le cifre dicono sempre cosa sono: ricavo **atteso** (il piano, solo per `active`) e **incassato** (registrato
 * dall'operatore, non verificato), costo **solo variabile dei modelli** convertito con il **tasso in vigore ogni
 * giorno** (di riferimento, non quello che una banca ha applicato), prezzo **IVA esclusa**. Senza piano o senza
 * cambio non si calcola il margine: si scrive cosa manca.
 */

export interface PlanView {
  code: string;
  label: string;
  monthlyPriceEur: number;
  active: boolean;
}

export interface MonthMargin extends HouseMargin {
  month: string;
  costUsd: number;
  /** vero per il mese in corso: la spesa è quella di oggi e il ricavo atteso è proporzionato */
  provisional: boolean;
  /** come è stato convertito il costo: quanti tassi, e quanto vecchio il più vecchio */
  conversion: Omit<DailyConversion, "costEur">;
}

export interface CommercialView {
  plan: PlanView | null;
  /** l'ultimo tasso salvato (quelli usati mese per mese sono in `conversion`) */
  rate: { eurPerUsd: number; rateDate: string; source: string; ageDays: number } | null;
  lastCompleteMonth: MonthMargin;
  currentMonth: MonthMargin;
  basis: string;
}

export const COMMERCIAL_BASIS =
  "ricavo atteso (prezzo del piano, IVA esclusa, solo per un abbonamento `active`) e incassato (registrato dall'operatore, non verificato da una banca); costo = solo il costo variabile dei modelli, convertito con il tasso di riferimento in vigore ogni giorno: non include server, backup, banda, persone né commissioni di pagamento, quindi il margine sovrastima la redditività. Il mese in corso è proporzionato ai giorni trascorsi, senza estrapolare";

const DAY_MS = 86_400_000;

/** Giorni da `rateDate` a `today` (entrambi `AAAA-MM-GG`), mai negativi. */
export function ageInDays(rateDate: string, today: string): number {
  return Math.max(0, Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${rateDate}T00:00:00Z`)) / DAY_MS));
}

export interface DailyCost {
  date: string;
  costUsd: number;
}

/** La spesa della casa in dollari, giorno per giorno, dei mesi chiesti. Dentro la transazione della casa (RLS). */
export async function readDailyCosts(
  db: DbClient,
  accountId: string,
  months: readonly string[],
): Promise<Map<string, DailyCost[]>> {
  const month = sql<string>`substr(${budgetLedger.date}::text, 1, 7)`;
  const rows = await db
    .select({ date: budgetLedger.date, costUsd: sql<string>`sum(${budgetLedger.costUsd})` })
    .from(budgetLedger)
    .where(and(eq(budgetLedger.accountId, accountId), sql`${month} in ${months}`))
    .groupBy(budgetLedger.date)
    .orderBy(asc(budgetLedger.date));
  const byMonth = new Map<string, DailyCost[]>(months.map((entry) => [entry, []]));
  for (const row of rows) byMonth.get(monthOf(row.date))?.push({ date: row.date, costUsd: Number(row.costUsd) });
  return byMonth;
}

export interface CommercialInputs {
  plan: PlanView | null;
  latest: StoredRate | undefined;
  /** tutta la storia dei tassi: serve a convertire ogni giorno con il tasso in vigore quel giorno */
  history: RatePoint[];
  /** ricevute − storni per mese */
  collected: Map<string, number>;
}

/** Piano, tassi e ricevute: sono dell'installazione e dell'operatore, quindi si leggono nel contesto operatore. */
export async function readCommercialInputs(
  db: DbClient,
  accountId: string,
  planCode: string | null,
  months: readonly string[],
): Promise<CommercialInputs> {
  return withOperator(db, async (tx) => {
    const [row] =
      planCode === null ? [] : await tx.select().from(subscriptionPlans).where(eq(subscriptionPlans.code, planCode));
    const rates = await tx.select().from(exchangeRates).orderBy(asc(exchangeRates.rateDate), asc(exchangeRates.fetchedAt));
    return {
      plan:
        row === undefined
          ? null
          : { code: row.code, label: row.label, monthlyPriceEur: Number(row.monthlyPriceEur), active: row.active },
      latest: await latestRate(tx),
      history: rates.map((rate) => ({ eurPerUsd: Number(rate.eurPerUsd), rateDate: rate.rateDate })),
      collected: await collectedByMonth(tx, accountId, months),
    };
  });
}

export function buildCommercial(input: {
  status: SubscriptionStatus;
  inputs: CommercialInputs;
  costs: Map<string, DailyCost[]>;
  today: string;
}): CommercialView {
  const { status, inputs, costs, today } = input;
  const { plan, latest, history, collected } = inputs;
  const current = monthOf(today);
  const last = previousMonth(current);
  const forMonth = (month: string, provisional: boolean): MonthMargin => {
    const days = costs.get(month) ?? [];
    const { costEur, ...conversion } = convertDaily(days, history);
    return {
      ...houseMargin({
        planPriceEur: plan?.monthlyPriceEur ?? null,
        subscriptionStatus: status,
        costEur,
        collectedEur: collected.get(month) ?? 0,
        // il mese in corso: il prezzo dei giorni passati contro la spesa fin qui (oggi compreso); niente estrapolazione
        ...(provisional && { prorate: { elapsedDays: Number(today.slice(8, 10)), daysInMonth: daysInMonth(month) } }),
      }),
      month,
      costUsd: Math.round(days.reduce((sum, day) => sum + day.costUsd, 0) * 1e6) / 1e6,
      provisional,
      conversion,
    };
  };
  return {
    plan,
    rate:
      latest === undefined
        ? null
        : { eurPerUsd: latest.eurPerUsd, rateDate: latest.rateDate, source: latest.source, ageDays: ageInDays(latest.rateDate, today) },
    lastCompleteMonth: forMonth(last, false),
    currentMonth: forMonth(current, true),
    basis: COMMERCIAL_BASIS,
  };
}

/** Il codice del piano della casa (per il listino), senza passare dal resoconto dei costi. */
export async function planCodeOf(db: DbClient, accountId: string): Promise<string | null> {
  const [row] = await db.select({ plan: accounts.subscriptionPlan }).from(accounts).where(eq(accounts.id, accountId));
  return row?.plan ?? null;
}
