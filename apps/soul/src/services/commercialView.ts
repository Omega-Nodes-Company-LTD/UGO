import { accounts, budgetLedger, subscriptionPlans, withOperator, type DbClient } from "@ugo/db";
import {
  houseMargin,
  monthOf,
  previousMonth,
  type HouseMargin,
  type SubscriptionStatus,
} from "@ugo/memory";
import { and, eq, sql } from "drizzle-orm";
import { latestRate, type StoredRate } from "./exchangeRate.js";

/**
 * Il margine di UNA casa, per l'operatore (UGOMKT-7, ADR-135). Solo lettura.
 *
 * Mostra due mesi: l'**ultimo mese completo** (confrontabile con un prezzo mensile) e il **mese in corso,
 * provvisorio** (spesa parziale contro un prezzo intero: il margine sembrerebbe più alto del vero).
 *
 * Le cifre dicono sempre cosa sono: ricavo **atteso, non incassato** (nessun pagamento esiste); costo **solo
 * variabile dei modelli**; prezzo IVA esclusa. Non si mostra mai un margine senza piano o senza cambio.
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
  /** vero per il mese in corso: la spesa è parziale */
  provisional: boolean;
}

export interface CommercialView {
  plan: PlanView | null;
  rate: { eurPerUsd: number; rateDate: string; source: string; ageDays: number } | null;
  lastCompleteMonth: MonthMargin;
  currentMonth: MonthMargin;
  basis: string;
}

export const COMMERCIAL_BASIS =
  "ricavo atteso (prezzo del piano, IVA esclusa, solo per un abbonamento `active`), non incassato; costo = solo il costo variabile dei modelli: non include server, backup, banda, persone né commissioni di pagamento, quindi il margine sovrastima la redditività";

const DAY_MS = 86_400_000;

/** Giorni da `rateDate` a `today` (entrambi `AAAA-MM-GG`), mai negativi. */
export function ageInDays(rateDate: string, today: string): number {
  return Math.max(0, Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${rateDate}T00:00:00Z`)) / DAY_MS));
}

/** La spesa della casa in dollari, per mese. Dentro la transazione della casa (RLS): solo il suo registro. */
export async function readMonthCosts(
  db: DbClient,
  accountId: string,
  months: readonly string[],
): Promise<Map<string, number>> {
  const month = sql<string>`substr(${budgetLedger.date}::text, 1, 7)`;
  const rows = await db
    .select({ month, costUsd: sql<string>`sum(${budgetLedger.costUsd})` })
    .from(budgetLedger)
    .where(and(eq(budgetLedger.accountId, accountId), sql`${month} in ${months}`))
    .groupBy(month);
  return new Map(rows.map((row) => [row.month, Number(row.costUsd)]));
}

/** Il piano della casa e l'ultimo cambio: il listino è dell'installazione, quindi serve il contesto operatore. */
export async function readPlanAndRate(
  db: DbClient,
  planCode: string | null,
): Promise<{ plan: PlanView | null; rate: StoredRate | undefined }> {
  return withOperator(db, async (tx) => {
    const [row] =
      planCode === null
        ? []
        : await tx.select().from(subscriptionPlans).where(eq(subscriptionPlans.code, planCode));
    return {
      plan:
        row === undefined
          ? null
          : { code: row.code, label: row.label, monthlyPriceEur: Number(row.monthlyPriceEur), active: row.active },
      rate: await latestRate(tx),
    };
  });
}

export function buildCommercial(input: {
  status: SubscriptionStatus;
  plan: PlanView | null;
  rate: StoredRate | undefined;
  costs: Map<string, number>;
  today: string;
}): CommercialView {
  const { status, plan, rate, costs, today } = input;
  const current = monthOf(today);
  const last = previousMonth(current);
  const forMonth = (month: string, provisional: boolean): MonthMargin => {
    const costUsd = costs.get(month) ?? 0;
    return {
      ...houseMargin({
        planPriceEur: plan?.monthlyPriceEur ?? null,
        subscriptionStatus: status,
        costUsd,
        eurPerUsd: rate?.eurPerUsd ?? null,
      }),
      month,
      costUsd,
      provisional,
    };
  };
  return {
    plan,
    rate:
      rate === undefined
        ? null
        : { eurPerUsd: rate.eurPerUsd, rateDate: rate.rateDate, source: rate.source, ageDays: ageInDays(rate.rateDate, today) },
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
