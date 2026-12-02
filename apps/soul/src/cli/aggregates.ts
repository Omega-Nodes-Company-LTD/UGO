import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z, ZodError } from "zod";
import { houseConfigSchema } from "./budgetSection.js";
import { rateSchema, receiptRowSchema } from "./commercialSection.js";
import type { InstallationInput } from "./costReport.js";

/**
 * Il file di aggregati (UGOMKT-7): l'uscita di `docs/finance/aggregati.sql`, per costruire `numbers.json`
 * senza che la CLI tocchi il database. Serve quando l'istanza vera gira su un'immagine che non ha ancora
 * `ugo cost-report`: chi ha accesso al database esegue UNA query di sola lettura e porta qui il risultato.
 *
 * Gli id nel file sono già anonimi (g1, a1, …): la CLI non conosce e non vuole conoscere quelli veri.
 */

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const aggregatesSchema = z.object({
  /** il giorno del database al momento della query */
  today: day,
  months: z.number().int().min(1).max(24),
  rows: z.array(
    z.object({
      gosinoId: z.string().min(1),
      month: z.string().regex(/^\d{4}-\d{2}$/),
      model: z.string().min(1),
      costUsd: z.number().nonnegative(),
    }),
  ),
  days: z.array(z.object({ accountId: z.string().min(1), date: day, costUsd: z.number().nonnegative() })),
  caps: z.array(z.object({ accountId: z.string().min(1), dailyBudgetUsd: z.number().nonnegative().nullable() })),
  houses: z.number().int().nonnegative(),
  /** opzionale: un file prodotto prima di questa aggiunta si legge ancora */
  houseConfigs: z.array(houseConfigSchema).optional(),
  /** opzionale: la storia dei tassi euro/dollaro (ADR-135), per convertire ogni giorno con il tasso in vigore */
  rates: z.array(rateSchema).optional(),
  /** opzionale: le ricevute registrate dall'operatore (ADR-136), per casa e mese, anonimizzate */
  receipts: z.array(receiptRowSchema).optional(),
  connectionIsOwner: z.boolean(),
});

export type Aggregates = z.infer<typeof aggregatesSchema>;

export function parseAggregates(raw: string): Aggregates {
  return aggregatesSchema.parse(JSON.parse(raw));
}

export function toInstallation(aggregates: Aggregates): InstallationInput {
  return {
    rows: aggregates.rows,
    days: aggregates.days,
    caps: aggregates.caps,
    houses: aggregates.houses,
    houseConfigs: aggregates.houseConfigs,
    rates: aggregates.rates,
    receipts: aggregates.receipts,
    connectionIsOwner: aggregates.connectionIsOwner,
  };
}

export class AggregatesError extends Error {}

/** Legge il file; un percorso relativo parte da dove è stato lanciato pnpm (come `ugo cfo`). */
export async function readAggregates(path: string): Promise<Aggregates> {
  let text: string;
  try {
    text = await readFile(resolve(process.env.INIT_CWD ?? process.cwd(), path), "utf8");
  } catch {
    throw new AggregatesError(`non riesco a leggere ${path}`);
  }
  try {
    return parseAggregates(text);
  } catch (error) {
    if (error instanceof ZodError || error instanceof SyntaxError) {
      throw new AggregatesError(`${path} non ha la forma dell'uscita di docs/finance/aggregati.sql`);
    }
    throw error;
  }
}
