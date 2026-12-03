import { exchangeRates, type DbClient } from "@ugo/db";
import { and, desc, eq } from "drizzle-orm";

/**
 * Il cambio euro/dollaro (UGOMKT-7, ADR-135).
 *
 * Il costo dei modelli è in dollari (come lo dichiara il fornitore), il prezzo del piano in euro. Il tasso lo
 * decide l'operatore: o lo scrive a mano, o lo chiede alla **BCE** — il tasso di riferimento, un dato pubblico.
 *
 * La chiamata alla BCE è **una GET senza chiave e senza nessun dato di casa**, che parte solo quando l'operatore
 * la chiede (nessun job in background, ADR-135). Come `searchPlace` (meteo) il fetcher è iniettabile. Se la BCE
 * non risponde, o risponde in un formato inatteso, **non si scrive niente**: mai un valore a metà.
 *
 * Il tasso di riferimento della BCE esce un giorno lavorativo alla volta (di solito nel pomeriggio, ora di
 * Francoforte): non è un prezzo di mercato né il tasso a cui un pagamento verrebbe incassato.
 */

export const ECB_DAILY_URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";
const TIMEOUT_MS = 8_000;
/** la risposta vera pesa poco più di un chilobyte e mezzo: oltre questo non è il file che aspettiamo */
const MAX_BYTES = 64 * 1024;

export class ExchangeRateError extends Error {}

export interface Rate {
  /** quanti euro per 1 dollaro */
  eurPerUsd: number;
  /** il giorno a cui il tasso si riferisce (`AAAA-MM-GG`) */
  rateDate: string;
}

const round6 = (value: number): number => Math.round(value * 1e6) / 1e6;

/**
 * Dal file XML dei tassi di riferimento: la BCE dà **dollari per 1 euro**, noi vogliamo euro per 1 dollaro.
 * Niente libreria XML nuova (la supply chain è nostra responsabilità, NIS2): il file ha una forma fissa e
 * due letture mirate bastano; qualunque cosa di diverso è un errore, non un'interpretazione.
 */
export function parseEcbDaily(xml: string): Rate {
  if (xml.length > MAX_BYTES) throw new ExchangeRateError("la risposta della BCE è troppo grande");
  const day = /<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml)?.[1];
  const usd = /<Cube\s+currency=['"]USD['"]\s+rate=['"](\d+(?:\.\d+)?)['"]/.exec(xml)?.[1];
  if (day === undefined || usd === undefined) throw new ExchangeRateError("la risposta della BCE non ha la forma attesa");
  const usdPerEur = Number(usd);
  if (!Number.isFinite(usdPerEur) || usdPerEur <= 0) throw new ExchangeRateError("la BCE ha dato un tasso non valido");
  const parsed = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== day) {
    throw new ExchangeRateError("la BCE ha dato una data non valida");
  }
  return { eurPerUsd: round6(1 / usdPerEur), rateDate: day };
}

export async function fetchEcbRate(fetcher: typeof fetch = fetch): Promise<Rate> {
  let text: string;
  try {
    // `redirect: "error"`: la risposta o è quella della BCE o non è niente
    const response = await fetcher(ECB_DAILY_URL, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "error" });
    if (!response.ok) throw new ExchangeRateError(`la BCE ha risposto ${String(response.status)}`);
    text = await response.text();
  } catch (error) {
    if (error instanceof ExchangeRateError) throw error;
    throw new ExchangeRateError("la BCE non è raggiungibile");
  }
  return parseEcbDaily(text);
}

export interface StoredRate extends Rate {
  source: "ecb" | "manual";
  fetchedAt: Date;
}

const toStored = (row: typeof exchangeRates.$inferSelect): StoredRate => ({
  eurPerUsd: Number(row.eurPerUsd),
  rateDate: row.rateDate,
  source: row.source === "ecb" ? "ecb" : "manual",
  fetchedAt: row.fetchedAt,
});

/** L'ultimo: la data più recente, e a parità l'inserito dopo. Va chiamata dentro `withOperator`. */
export async function latestRate(db: DbClient): Promise<StoredRate | undefined> {
  const [row] = await db
    .select()
    .from(exchangeRates)
    .orderBy(desc(exchangeRates.rateDate), desc(exchangeRates.fetchedAt))
    .limit(1);
  return row === undefined ? undefined : toStored(row);
}

export async function recentRates(db: DbClient, limit = 10): Promise<StoredRate[]> {
  const rows = await db
    .select()
    .from(exchangeRates)
    .orderBy(desc(exchangeRates.rateDate), desc(exchangeRates.fetchedAt))
    .limit(limit);
  return rows.map(toStored);
}

/**
 * Aggiunge un tasso. Solo inserimenti: correggere un tasso è inserirne un altro. Chiedere alla BCE due volte lo
 * stesso giorno non riempie la storia di righe uguali: se c'è già quella riga, la restituisce.
 */
export async function saveRate(db: DbClient, rate: Rate, source: "ecb" | "manual"): Promise<StoredRate> {
  if (source === "ecb") {
    // lo stesso tasso della BCE per lo stesso giorno c'è già (anche se nel frattempo l'operatore ne ha scritto
    // uno a mano, che nell'ordine per data viene dopo): non si aggiunge una riga uguale
    const [same] = await db
      .select()
      .from(exchangeRates)
      .where(
        and(
          eq(exchangeRates.source, "ecb"),
          eq(exchangeRates.rateDate, rate.rateDate),
          eq(exchangeRates.eurPerUsd, rate.eurPerUsd.toFixed(6)),
        ),
      )
      .limit(1);
    if (same !== undefined) return toStored(same);
  }
  const [row] = await db
    .insert(exchangeRates)
    .values({ eurPerUsd: rate.eurPerUsd.toFixed(6), rateDate: rate.rateDate, source })
    .returning();
  if (row === undefined) throw new ExchangeRateError("il tasso non è stato salvato");
  return toStored(row);
}
