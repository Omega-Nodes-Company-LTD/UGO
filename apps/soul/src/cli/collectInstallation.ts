import { accounts, budgetLedger, exchangeRates, subscriptionPlans, subscriptionReceipts, type DbClient } from "@ugo/db";
import { asc, gte, sql } from "drizzle-orm";
import type { InstallationInput } from "./costReport.js";

/**
 * La lettura dell'installazione intera dal database (UGOMKT-7). Sta qui e non in `costReport.ts`
 * (regola 10: oltre le 200 righe si estrae): quel file è la parte pura, questo è l'unico pezzo che
 * parla col database.
 *
 * Richiede la connessione dell'owner per essere completo: `budget_ledger` non ha `FORCE ROW LEVEL
 * SECURITY`, quindi sotto `ugo_app` la query riesce ma non vede nessuna riga di spesa. Per questo il
 * risultato dichiara `connectionIsOwner`, e chi lo usa non lo spaccia per l'installazione intera.
 */
export async function collectInstallation(db: DbClient, from: string): Promise<InstallationInput> {
  const month = sql<string>`substr(${budgetLedger.date}::text, 1, 7)`;
  const grouped = await db
    .select({
      gosinoId: budgetLedger.gosinoId,
      month,
      model: budgetLedger.model,
      costUsd: sql<string>`sum(${budgetLedger.costUsd})`,
    })
    .from(budgetLedger)
    .where(gte(budgetLedger.date, from))
    .groupBy(budgetLedger.gosinoId, month, budgetLedger.model);

  const daily = await db
    .select({
      accountId: budgetLedger.accountId,
      date: budgetLedger.date,
      costUsd: sql<string>`sum(${budgetLedger.costUsd})`,
    })
    .from(budgetLedger)
    .where(gte(budgetLedger.date, from))
    .groupBy(budgetLedger.accountId, budgetLedger.date);

  const houses = await db
    .select({
      id: accounts.id,
      cap: accounts.dailyBudgetUsd,
      subscriptionStatus: accounts.subscriptionStatus,
      monthly: accounts.monthlyBudgetUsd,
      warningEnabled: accounts.warningEnabled,
      warningScope: accounts.warningScope,
      warningDays: accounts.warningDays,
      planPrice: subscriptionPlans.monthlyPriceEur,
    })
    .from(accounts)
    .leftJoin(subscriptionPlans, sql`${subscriptionPlans.code} = ${accounts.subscriptionPlan}`);
  // ADR-135: la storia dei tassi (si converte ogni giorno con quello in vigore). Come per le spese, un ruolo che non
  // è l'owner non la vede (RLS): il file dice «non misurato» e non lo spaccia per l'installazione intera
  const rates = await db.select().from(exchangeRates).orderBy(asc(exchangeRates.rateDate), asc(exchangeRates.fetchedAt));
  // ADR-136: le ricevute registrate dall'operatore, per casa, mese e tipo. MAI il riferimento del documento
  const receipts = await db
    .select({
      accountId: subscriptionReceipts.accountId,
      periodMonth: subscriptionReceipts.periodMonth,
      kind: subscriptionReceipts.kind,
      amount: sql<string>`sum(${subscriptionReceipts.amountEur})`,
    })
    .from(subscriptionReceipts)
    .where(gte(subscriptionReceipts.periodMonth, from.slice(0, 7)))
    .groupBy(subscriptionReceipts.accountId, subscriptionReceipts.periodMonth, subscriptionReceipts.kind);

  const who = await db.execute(sql`
    select (current_user = (select tableowner from pg_tables where schemaname = 'public' and tablename = 'budget_ledger')
            or coalesce((select rolsuper from pg_roles where rolname = current_user), false)) as owner`);
  const rows = (who as unknown as { rows?: { owner: boolean }[] }).rows ?? (who as unknown as { owner: boolean }[]);

  return {
    rows: grouped.map((row) => ({
      gosinoId: row.gosinoId,
      month: row.month,
      model: row.model,
      costUsd: Number(row.costUsd),
    })),
    days: daily.map((row) => ({ accountId: row.accountId, date: row.date, costUsd: Number(row.costUsd) })),
    caps: houses.map((house) => ({
      accountId: house.id,
      dailyBudgetUsd: house.cap === null ? null : Number(house.cap),
    })),
    houses: houses.length,
    houseConfigs: houses.map((house) => ({
      accountId: house.id,
      subscriptionStatus: house.subscriptionStatus,
      monthlyBudgetUsd: house.monthly === null ? null : Number(house.monthly),
      warningEnabled: house.warningEnabled,
      warningScope: house.warningScope,
      warningDays: house.warningDays,
      planPriceEur: house.planPrice === null ? null : Number(house.planPrice),
    })),
    rates: rates.map((rate) => ({ eurPerUsd: Number(rate.eurPerUsd), rateDate: rate.rateDate, source: rate.source })),
    receipts: receipts.flatMap((row) =>
      row.accountId === null
        ? []
        : [{ accountId: row.accountId, periodMonth: row.periodMonth, kind: row.kind === "reversal" ? ("reversal" as const) : ("receipt" as const), amountEur: Number(row.amount) }],
    ),
    connectionIsOwner: rows[0]?.owner === true,
  };
}
