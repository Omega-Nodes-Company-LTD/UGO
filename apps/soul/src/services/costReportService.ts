import { accounts, budgetLedger, gosini, type DbClient } from "@ugo/db";
import {
  asSubscriptionStatus,
  budgetStatus,
  capReports,
  monthOf,
  resolveWarning,
  summariseMonths,
  warningApplies,
  windowStart,
  type BudgetStatus,
  type CapReport,
  type ConfiguredModels,
  type DaySpend,
  type MonthSummary,
  type SpendByModel,
  type SubscriptionStatus,
  type WarningConfig,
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
  /** la soglia di default, in giorni, se la casa non ne ha una sua (`UGO_CAP_ALERT_DAYS`) */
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
  /** configurazione amministrativa: NON la prova di un pagamento, e non si deduce dall'uso */
  subscription: { status: SubscriptionStatus; plan: string | null };
  /** il budget del mese in corso; solo avvisa, il tetto giornaliero è l'unico che ferma */
  budget: BudgetStatus & { alert: boolean };
  warning: WarningConfig & { applies: boolean };
  /** prezzo e cambio non sono configurati: nessun margine, nessun ricavo */
  pricing: { configured: false; note: string };
}

export const PRICING_NOTE =
  "non si calcola in questo pannello, ma con `ugo cfo` da docs/finance/pricing.json (prezzo IVA esclusa, cambio fisso)";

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
    .select({
      cap: accounts.dailyBudgetUsd,
      monthly: accounts.monthlyBudgetUsd,
      status: accounts.subscriptionStatus,
      plan: accounts.subscriptionPlan,
      warningEnabled: accounts.warningEnabled,
      warningScope: accounts.warningScope,
      warningDays: accounts.warningDays,
    })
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

  // una casa senza riga (o con colonne mai configurate) vale i default: nessuna installazione si rompe
  const status = asSubscriptionStatus(own?.status ?? "none");
  const warning = resolveWarning(
    { enabled: own?.warningEnabled ?? null, scope: own?.warningScope ?? null, days: own?.warningDays ?? null },
    options.capAlertDays,
  );
  const applies = warningApplies(warning, status);

  const thisMonth = monthOf(options.today);
  const monthDays = days.filter((day) => monthOf(day.date) === thisMonth && day.costUsd > 0);
  const budget = budgetStatus({
    monthlyBudgetUsd: own?.monthly === null || own?.monthly === undefined ? null : Number(own.monthly),
    spentUsd: monthDays.reduce((sum, day) => sum + day.costUsd, 0),
    today: options.today,
    firstSpendDay: monthDays.map((day) => day.date).sort()[0] ?? null,
    thresholdDays: warning.days,
  });

  return {
    months: summariseMonths(rows, options.models).map((summary) => ({
      ...summary,
      perGosino: summary.perGosino.map((entry) => ({ ...entry, name: names.get(entry.gosinoId) ?? "" })),
    })),
    // spento o fuori ambito: i giorni a tetto restano visibili, ma NON diventano un avviso
    caps: capReports(days, dailyCapUsd, warning.days).map((cap) => ({ ...cap, alert: applies && cap.alert })),
    dailyCapUsd,
    capAlertDays: warning.days,
    from,
    subscription: { status, plan: own?.plan ?? null },
    budget: { ...budget, alert: applies && (budget.state === "projected" || budget.state === "exhausted") },
    warning: { ...warning, applies },
    pricing: { configured: false, note: PRICING_NOTE },
  };
}
