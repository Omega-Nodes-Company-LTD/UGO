import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { DbClient } from "@ugo/db";
import {
  DEFAULT_CHAT_MODEL,
  DEFAULT_EMBED_MODEL,
  DEFAULT_STT_MODEL,
  DEFAULT_TTS_MODEL,
  DEFAULT_VISION_MODEL,
  windowStart,
} from "@ugo/memory";
import { parseEnv } from "@ugo/shared";
import { z, ZodError } from "zod";
import { CfoRefusal, parseNumbers, renderCfo } from "./cfo.js";
import { AggregatesError, readAggregates, toInstallation } from "./aggregates.js";
import { collectInstallation } from "./collectInstallation.js";
import { buildNumbers, NUMBERS_SCHEMA_VERSION, type InstallationInput } from "./costReport.js";
import { PricingError, readPricing, type Pricing } from "./pricing.js";

/**
 * I due comandi di UGOMKT-7. Stanno qui e non in `cli.ts` (regola 10: oltre le 200 righe si estrae).
 *
 *   ugo cost-report --reale [--mesi 6] [--prezzi docs/finance/pricing.json] > docs/finance/numbers.json
 *   ugo cfo --numeri docs/finance/numbers.json > docs/finance/CFO.md
 *
 * stdout è per i dati, stderr per quel che serve a chi guarda: come `export`.
 */

/** Una variabile vuota vale «non impostata»: un `.env` con `OPENROUTER_CHAT_MODEL=` non deve azzerare il modello. */
const model = (fallback: string) =>
  z.preprocess((value) => (value === "" ? undefined : value), z.string().min(1).default(fallback));

const costEnvSchema = z.object({
  OPENROUTER_CHAT_MODEL: model(DEFAULT_CHAT_MODEL),
  OPENROUTER_TTS_MODEL: model(DEFAULT_TTS_MODEL),
  OPENROUTER_EMBED_MODEL: model(DEFAULT_EMBED_MODEL),
  OPENROUTER_STT_MODEL: model(DEFAULT_STT_MODEL),
  OPENROUTER_VISION_MODEL: model(DEFAULT_VISION_MODEL),
  UGO_DAILY_BUDGET_USD: z.coerce.number().positive().default(0.5),
  UGO_CAP_ALERT_DAYS: z.coerce.number().int().min(1).max(31).default(3),
  TZ: z.string().min(1).default("Europe/Rome"),
});

const MAX_MONTHS = 24;

function parseMonths(raw: string | undefined): number | undefined {
  if (raw === undefined) return 6;
  const months = Number(raw);
  return Number.isInteger(months) && months >= 1 && months <= MAX_MONTHS ? months : undefined;
}

export async function runCostReport(
  db: DbClient,
  options: { reale: boolean; mesi: string | undefined; prezzi?: string | undefined },
): Promise<number> {
  const months = parseMonths(options.mesi);
  if (months === undefined) {
    console.error(`errore: --mesi accetta un intero da 1 a ${String(MAX_MONTHS)}`);
    return 1;
  }
  const env = parseEnv(costEnvSchema);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: env.TZ }).format(new Date());
  const pricing = await loadPricing(options.prezzi, today);
  if (pricing === "errore") return 1;
  const input = await collectInstallation(db, windowStart(today, months));
  return emit(input, env, { today, months }, options.reale, pricing);
}

/** Il prezzo e il cambio (ADR-134). Un file invalido ferma tutto: mai un «nessun prezzo» che nasconda un refuso. */
async function loadPricing(path: string | undefined, today: string): Promise<Pricing | undefined | "errore"> {
  try {
    return await readPricing(path, today);
  } catch (error) {
    if (error instanceof PricingError) {
      console.error(`errore: ${error.message}`);
      return "errore";
    }
    throw error;
  }
}

/**
 * Lo stesso file, ma dagli aggregati di `docs/finance/aggregati.sql` invece che dal database: serve quando
 * l'istanza vera non ha ancora questa CLI. Le variabili d'ambiente (modelli, tetto di processo) devono
 * essere quelle dell'istanza che ha prodotto gli aggregati: la categoria si ricava dal modello.
 */
export async function runCostReportFromFile(
  path: string,
  options: { reale: boolean; mesi?: string | undefined; prezzi?: string | undefined },
): Promise<number> {
  let aggregates;
  try {
    aggregates = await readAggregates(path);
  } catch (error) {
    if (error instanceof AggregatesError) {
      console.error(`errore: ${error.message}`);
      return 1;
    }
    throw error;
  }
  // i mesi li ha fissati la query (in cima ad aggregati.sql): un --mesi diverso non può cambiarli, e
  // tacere farebbe credere a chi lancia di aver chiesto una finestra che il file non ha
  if (options.mesi !== undefined && options.mesi !== String(aggregates.months)) {
    console.error(
      `avviso: --mesi ${options.mesi} ignorato: gli aggregati coprono ${String(aggregates.months)} mesi ` +
        "(il numero sta in cima a docs/finance/aggregati.sql: cambialo lì e riesegui la query).",
    );
  }
  const pricing = await loadPricing(options.prezzi, aggregates.today);
  if (pricing === "errore") return 1;
  return emit(
    toInstallation(aggregates),
    parseEnv(costEnvSchema),
    { today: aggregates.today, months: aggregates.months },
    options.reale,
    pricing,
  );
}

function emit(
  input: InstallationInput,
  env: z.infer<typeof costEnvSchema>,
  when: { today: string; months: number },
  reale: boolean,
  pricing: Pricing | undefined,
): number {
  const numbers = buildNumbers(input, {
    models: {
      chat: env.OPENROUTER_CHAT_MODEL,
      voice: env.OPENROUTER_TTS_MODEL,
      embeddings: env.OPENROUTER_EMBED_MODEL,
      dictation: env.OPENROUTER_STT_MODEL,
      vision: env.OPENROUTER_VISION_MODEL,
    },
    today: when.today,
    months: when.months,
    defaultDailyCapUsd: env.UGO_DAILY_BUDGET_USD,
    capAlertDays: env.UGO_CAP_ALERT_DAYS,
    attestedReal: reale,
    now: new Date(),
    pricing,
  });
  process.stdout.write(`${JSON.stringify(numbers, null, 2)}\n`);
  if (numbers.measured) {
    console.error(`numbers.json: misurato su ${String(numbers.houses)} case e ${String(numbers.gosinoMonths)} gosino-mesi.`);
  } else {
    console.error("numbers.json: NON misurato, e il CFO non lo leggerà:");
    for (const reason of numbers.unmeasuredReasons) console.error(`  - ${reason}`);
  }
  return 0;
}

export async function runCfo(numbersPath: string | undefined): Promise<number> {
  if (numbersPath === undefined) {
    console.error("errore: --numeri <file> è obbligatorio (es. docs/finance/numbers.json)");
    return 1;
  }
  let text: string;
  try {
    // `pnpm --filter soul` esegue da apps/soul: un percorso relativo si legge dalla cartella da cui
    // chi ha scritto il comando ha lanciato pnpm (INIT_CWD), che è dove il suo file sta davvero
    text = await readFile(resolve(process.env.INIT_CWD ?? process.cwd(), numbersPath), "utf8");
  } catch {
    console.error(`errore: non riesco a leggere ${numbersPath}`);
    return 1;
  }
  try {
    process.stdout.write(renderCfo(parseNumbers(text)));
    return 0;
  } catch (error) {
    if (error instanceof CfoRefusal) {
      console.error(`${error.message}:`);
      for (const reason of error.reasons) console.error(`  - ${reason}`);
      return 1;
    }
    if (error instanceof ZodError || error instanceof SyntaxError) {
      console.error(`errore: ${numbersPath} non ha la forma attesa (schema ${String(NUMBERS_SCHEMA_VERSION)})`);
      return 1;
    }
    throw error;
  }
}
