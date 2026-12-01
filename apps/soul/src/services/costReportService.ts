import { accounts, budgetLedger, gosini, type DbClient } from "@ugo/db";
import {
  capReports,
  summariseMonths,
  windowStart,
  type CapReport,
  type ConfiguredModels,
  type DaySpend,
  type MonthSummary,
  type SpendByModel,
} from "@ugo/memory";
import { and, eq, gte, sql } from "drizzle-orm";

/**
 * Il costo reale di una casa, dal salvadanaio (UGOMKT-7).
 *
 * Solo lettura, e solo di una casa: gira nella transazione che dichiara l'account (ADR-062), quindi
 * il database stesso non fa vedere le righe di un'altra famiglia. La media e la mediana sull'intera
 * installazione NON escono di qui: attraversare le case è compito della riga di comando.
 *
 * Numeri e id, mai contenuti (regola 6). Il nome della creatura è quello che il pannello mostra già.
 */

export interface CostReportOptions {
  /** quanti mesi, contando quello in corso */
  months: number;
  models: ConfiguredModels;
  /** il tetto di processo, se la casa non ne ha uno suo */
  defaultDailyCapUsd: number;
  /** quanti giorni a tetto in un mese fanno scattare l'avviso */
  capAlertDays: number;
  /** oggi, nel fuso della casa (`YYYY-MM-DD`) */
  today: string;
}

export interface CostReport {
  months: (MonthSummary & { perGosino: { gosinoId: string; name: string; totalUsd: number }[] })[];
  caps: CapReport[];
  dailyCapUsd: number;
  capAlertDays: number;
  /** da dove comincia la finestra: i mesi più vecchi non sono nel conto */
  from: string;
}

export async function readCostReport(
  db: DbClient,
  accountId: string,
  options: CostReportOptions,
): Promise<CostReport> {
  const from = windowStart(options.today, options.months);
  const month = sql<string>`substr(${budgetLedger.date}::text, 1, 7)`;

  const grouped = await db
    .select({
      gosinoId: budgetLedger.gosinoId,
      month,
      model: budgetLedger.model,
      costUsd: sql<string>`sum(${budgetLedger.costUsd})`,
    })
    .from(budgetLedger)
    .where(and(eq(budgetLedger.accountId, accountId), gte(budgetLedger.date, from)))
    .groupBy(budgetLedger.gosinoId, month, budgetLedger.model);

  const daily = await db
    .select({ date: budgetLedger.date, costUsd: sql<string>`sum(${budgetLedger.costUsd})` })
    .from(budgetLedger)
    .where(and(eq(budgetLedger.accountId, accountId), gte(budgetLedger.date, from)))
    .groupBy(budgetLedger.date);

  const [own] = await db
    .select({ cap: accounts.dailyBudgetUsd })
    .from(accounts)
    .where(eq(accounts.id, accountId));
  const dailyCapUsd =
    own?.cap === null || own?.cap === undefined ? options.defaultDailyCapUsd : Number(own.cap);

  const names = new Map(
    (await db.select({ id: gosini.id, name: gosini.name }).from(gosini).where(eq(gosini.accountId, accountId))).map(
      (row) => [row.id, row.name] as const,
    ),
  );

  const rows: SpendByModel[] = grouped.map((row) => ({
    gosinoId: row.gosinoId,
    month: row.month,
    model: row.model,
    costUsd: Number(row.costUsd),
  }));
  const days: DaySpend[] = daily.map((row) => ({ date: row.date, costUsd: Number(row.costUsd) }));

  return {
    months: summariseMonths(rows, options.models).map((summary) => ({
      ...summary,
      perGosino: summary.perGosino.map((entry) => ({ ...entry, name: names.get(entry.gosinoId) ?? "" })),
    })),
    caps: capReports(days, dailyCapUsd, options.capAlertDays),
    dailyCapUsd,
    capAlertDays: options.capAlertDays,
    from,
  };
}
