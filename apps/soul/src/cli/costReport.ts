import { accounts, budgetLedger, type DbClient } from "@ugo/db";
import {
  capReports,
  mean,
  median,
  p90,
  summariseMonths,
  windowStart,
  type ConfiguredModels,
  type CostCategory,
  type DaySpend,
  type SpendByModel,
} from "@ugo/memory";
import { gte, sql } from "drizzle-orm";
import { z } from "zod";

/**
 * `numbers.json`: il costo variabile REALE per gosino, dell'installazione intera (UGOMKT-7).
 *
 * Diverso dal pannello: il pannello è di una casa e passa da RLS; qui si attraversano le case, e
 * serve la connessione dell'owner del database (senza `FORCE ROW LEVEL SECURITY` l'owner vede tutto,
 * `ugo_app` no). Se la connessione non è l'owner i numeri sono parziali, e il file lo dice.
 *
 * Nessun id nel file: né case né creature. Solo conteggi e cifre aggregate (regola 6).
 *
 * `measured` è vero solo se (1) chi lancia attesta che è un'istanza vera (`--reale`), (2) la connessione
 * è quella dell'owner e (3) c'è almeno un gosino-mese. Altrimenti il CFO si rifiuta di leggerlo: una
 * stima non si presenta come un dato.
 */

export const NUMBERS_SCHEMA_VERSION = 1;
/** sotto questa soglia di gosino-mesi, media e mediana non dicono niente di un «normale» */
export const MIN_GOSINO_MONTHS = 3;

const stats = z.object({ meanUsd: z.number(), medianUsd: z.number(), p90Usd: z.number(), maxUsd: z.number() });

export const numbersSchema = z.object({
  schema: z.literal(NUMBERS_SCHEMA_VERSION),
  generatedAt: z.string(),
  source: z.literal("budget_ledger"),
  currency: z.literal("USD"),
  measured: z.boolean(),
  unmeasuredReasons: z.array(z.string()),
  window: z.object({ from: z.string(), months: z.number().int().positive() }),
  houses: z.number().int().nonnegative(),
  gosinoMonths: z.number().int().nonnegative(),
  sufficient: z.boolean(),
  perGosinoMonth: stats,
  /** quota di ogni categoria sul totale (somma 1, o tutte 0 senza spesa) */
  categoryShare: z.record(z.string(), z.number()),
  /** costo medio per gosino-mese di ogni categoria */
  categoryMeanPerGosinoMonthUsd: z.record(z.string(), z.number()),
  monthly: z.array(
    z.object({ month: z.string(), gosini: z.number().int(), totalUsd: z.number() }).and(stats),
  ),
  dailyCap: z.object({
    defaultUsd: z.number(),
    housesWithOwnCap: z.number().int(),
    capAlertDays: z.number().int(),
    /** case che in almeno un mese della finestra hanno toccato il tetto per più giorni della soglia */
    housesOverAlertThreshold: z.number().int(),
  }),
  /** vuoto finché qualcuno non dà un prezzo: il CFO non inventa un margine */
  pricing: z.object({ monthlyPriceEur: z.number().nullable(), eurPerUsd: z.number().nullable() }),
});

export type Numbers = z.infer<typeof numbersSchema>;

export interface DailyByHouse extends DaySpend {
  accountId: string;
}

export interface InstallationInput {
  rows: SpendByModel[];
  days: DailyByHouse[];
  /** il tetto proprio di ogni casa (`null` = quello di processo) */
  caps: { accountId: string; dailyBudgetUsd: number | null }[];
  houses: number;
  /** la connessione vede tutte le case? */
  connectionIsOwner: boolean;
}

export interface BuildOptions {
  models: ConfiguredModels;
  today: string;
  months: number;
  defaultDailyCapUsd: number;
  capAlertDays: number;
  /** chi lancia attesta che il database è quello di un'istanza vera */
  attestedReal: boolean;
  now: Date;
}

const CATEGORIES: CostCategory[] = ["chat", "voice", "embeddings", "dictation", "vision", "other"];

function zeroed(): Record<string, number> {
  return Object.fromEntries(CATEGORIES.map((category) => [category, 0]));
}

/** Funzione pura: dalle righe del registro al file. Niente database qui. */
export function buildNumbers(input: InstallationInput, options: BuildOptions): Numbers {
  const summaries = summariseMonths(input.rows, options.models);
  const perGosinoMonth = summaries.flatMap((summary) => summary.perGosino.map((entry) => entry.totalUsd));
  const gosinoMonths = perGosinoMonth.length;
  const grand = summaries.reduce((acc, summary) => acc + summary.totalUsd, 0);

  const byCategory = zeroed();
  for (const summary of summaries) {
    for (const category of CATEGORIES) byCategory[category] = (byCategory[category] ?? 0) + summary.byCategory[category];
  }
  const categoryShare = zeroed();
  const categoryMean = zeroed();
  for (const category of CATEGORIES) {
    categoryShare[category] = grand === 0 ? 0 : round6((byCategory[category] ?? 0) / grand);
    categoryMean[category] = gosinoMonths === 0 ? 0 : round6((byCategory[category] ?? 0) / gosinoMonths);
  }

  // le case che toccano il tetto più giorni della soglia in un mese (una casa conta una volta)
  const capByHouse = new Map(input.caps.map((cap) => [cap.accountId, cap.dailyBudgetUsd]));
  const houseIds = new Set(input.days.map((day) => day.accountId));
  let over = 0;
  for (const accountId of houseIds) {
    const own = capByHouse.get(accountId);
    const cap = own ?? options.defaultDailyCapUsd;
    const days = input.days.filter((day) => day.accountId === accountId);
    if (capReports(days, cap, options.capAlertDays).some((report) => report.alert)) over += 1;
  }

  const reasons: string[] = [];
  if (!options.attestedReal) reasons.push("non è stato attestato che il database sia quello di un'istanza vera (--reale)");
  if (!input.connectionIsOwner) reasons.push("la connessione non è quella dell'owner: la sicurezza per riga può nascondere altre case");
  if (gosinoMonths === 0) reasons.push("nessuna riga di spesa nella finestra");

  return {
    schema: NUMBERS_SCHEMA_VERSION,
    generatedAt: options.now.toISOString(),
    source: "budget_ledger",
    currency: "USD",
    measured: reasons.length === 0,
    unmeasuredReasons: reasons,
    window: { from: windowStart(options.today, options.months), months: options.months },
    houses: input.houses,
    gosinoMonths,
    sufficient: gosinoMonths >= MIN_GOSINO_MONTHS,
    perGosinoMonth: {
      meanUsd: mean(perGosinoMonth),
      medianUsd: median(perGosinoMonth),
      p90Usd: p90(perGosinoMonth),
      maxUsd: gosinoMonths === 0 ? 0 : Math.max(...perGosinoMonth),
    },
    categoryShare,
    categoryMeanPerGosinoMonthUsd: categoryMean,
    monthly: summaries.map((summary) => ({
      month: summary.month,
      gosini: summary.gosini,
      totalUsd: summary.totalUsd,
      meanUsd: summary.meanUsd,
      medianUsd: summary.medianUsd,
      p90Usd: summary.p90Usd,
      maxUsd: summary.maxUsd,
    })),
    dailyCap: {
      defaultUsd: options.defaultDailyCapUsd,
      housesWithOwnCap: input.caps.filter((cap) => cap.dailyBudgetUsd !== null).length,
      capAlertDays: options.capAlertDays,
      housesOverAlertThreshold: over,
    },
    pricing: { monthlyPriceEur: null, eurPerUsd: null },
  };
}

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

/** Legge dal database dell'installazione intera. Richiede la connessione dell'owner per essere completo. */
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

  const houses = await db.select({ id: accounts.id, cap: accounts.dailyBudgetUsd }).from(accounts);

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
    connectionIsOwner: rows[0]?.owner === true,
  };
}
