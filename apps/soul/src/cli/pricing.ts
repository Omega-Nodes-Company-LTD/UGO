import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z, ZodError } from "zod";

/**
 * La configurazione commerciale (UGOMKT-7, ADR-134): il prezzo e il cambio con cui il CFO calcola il margine.
 *
 * Vive in un **file versionato**, `docs/finance/pricing.json`, perché è una decisione commerciale: sta nel
 * repo con la sua data e la sua storia, non in una variabile d'ambiente né nel database. Qui **non si
 * inventa niente**: un valore assente è `null`, e senza prezzo o senza cambio il margine non si calcola.
 *
 * Il prezzo è IVA **esclusa** (`vatBasis` è un letterale, così nessuno può scrivere un lordo per sbaglio) e
 * il cambio è un **tasso fisso con la sua data**: il margine dipende da quel tasso, e il CFO lo dice.
 */

export const PRICING_SCHEMA_VERSION = 1;
export const DEFAULT_PRICING_PATH = "docs/finance/pricing.json";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "la data è AAAA-MM-GG");

export const pricingSchema = z
  .object({
    schema: z.literal(PRICING_SCHEMA_VERSION),
    /** euro al mese per gosino, IVA esclusa; `null` = non deciso */
    monthlyPriceEur: z.number().positive().nullable(),
    /** il prezzo è sempre al netto dell'IVA */
    vatBasis: z.literal("excluded"),
    /** quanti euro per 1 dollaro; `null` = non deciso */
    eurPerUsd: z.number().positive().nullable(),
    /** il giorno in cui il tasso è stato fissato: obbligatorio se il tasso c'è */
    eurPerUsdDate: day.nullable(),
    note: z.string().max(500).optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.eurPerUsd !== null && value.eurPerUsdDate === null) {
      context.addIssue({ code: "custom", path: ["eurPerUsdDate"], message: "un cambio senza la data in cui è stato fissato non si accetta" });
    }
    if (value.eurPerUsd === null && value.eurPerUsdDate !== null) {
      context.addIssue({ code: "custom", path: ["eurPerUsd"], message: "c'è una data del cambio ma non il cambio" });
    }
    // V8 accetta «2026-02-31» e lo sposta a marzo: si confronta con la data che ne esce
    const parsed = value.eurPerUsdDate === null ? null : new Date(`${value.eurPerUsdDate}T00:00:00Z`);
    if (parsed !== null && (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value.eurPerUsdDate)) {
      context.addIssue({ code: "custom", path: ["eurPerUsdDate"], message: "la data del cambio non esiste" });
    }
  });

export type Pricing = z.infer<typeof pricingSchema>;

export class PricingError extends Error {}

/** Il file, validato. `today` serve a rifiutare una data nel futuro (un tasso non si fissa domani). */
export function parsePricing(raw: string, today: string): Pricing {
  let pricing: Pricing;
  try {
    pricing = pricingSchema.parse(JSON.parse(raw));
  } catch (error) {
    if (error instanceof ZodError) throw new PricingError(z.prettifyError(error));
    if (error instanceof SyntaxError) throw new PricingError("non è JSON valido");
    throw error;
  }
  if (pricing.eurPerUsdDate !== null && pricing.eurPerUsdDate > today) {
    throw new PricingError(`la data del cambio (${pricing.eurPerUsdDate}) è nel futuro rispetto a oggi (${today})`);
  }
  return pricing;
}

/**
 * Legge `--prezzi <file>`, o `docs/finance/pricing.json` se c'è. Un file **indicato** e assente è un errore;
 * il file di default assente vale «nessuna configurazione». Un file presente ma non valido è SEMPRE un
 * errore: mai un silenzioso «nessun prezzo» che nasconda un refuso.
 */
export async function readPricing(path: string | undefined, today: string): Promise<Pricing | undefined> {
  const target = path ?? DEFAULT_PRICING_PATH;
  let text: string;
  try {
    // `pnpm --filter soul` esegue da apps/soul: un percorso relativo parte da dove è stato lanciato pnpm
    text = await readFile(resolve(process.env.INIT_CWD ?? process.cwd(), target), "utf8");
  } catch {
    if (path === undefined) return undefined;
    throw new PricingError(`non riesco a leggere ${path}`);
  }
  try {
    return parsePricing(text, today);
  } catch (error) {
    if (error instanceof PricingError) throw new PricingError(`${target}: ${error.message}`);
    throw error;
  }
}
