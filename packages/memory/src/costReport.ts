/**
 * Il costo reale per gosino, letto dal salvadanaio (UGOMKT-7, PROGETTO §6).
 *
 * Tutto qui è **funzione pura**: niente database, niente rete. Chi chiama porta le righe già
 * raggruppate dal `budget_ledger` e i modelli configurati; qui si dividono per categoria e si
 * riassumono. Il costo non si calcola mai da un listino (ADR-125 §5): è quello che il fornitore
 * ha dichiarato riga per riga, e questo modulo lo somma soltanto.
 *
 * Due limiti dichiarati, perché i numeri non mentano per omissione:
 *  - la categoria si ricava dal **modello**: il sogno usa il modello della chat, quindi nel
 *    registro è indistinguibile da essa e finisce in `chat`;
 *  - un «gosino del mese» è un gosino con **almeno una riga** in quel mese: chi non ha chiamato
 *    nessuno non entra nella media (altrimenti la media dipenderebbe da quante creature dormono).
 */

export type CostCategory = "chat" | "voice" | "embeddings" | "dictation" | "vision" | "other";

/** L'ordine conta: se due categorie usano lo stesso modello, vince la prima di questo elenco. */
export const CATEGORY_ORDER = ["chat", "voice", "embeddings", "dictation", "vision"] as const;

export type ConfiguredModels = Record<(typeof CATEGORY_ORDER)[number], string>;

/** Un modello fuori dall'elenco (storico, cambiato) va in `other`: il totale non perde un centesimo. */
export function categoryOf(model: string, models: ConfiguredModels): CostCategory {
  for (const category of CATEGORY_ORDER) {
    if (models[category] === model) return category;
  }
  return "other";
}

/** Il mese (`YYYY-MM`) di un giorno del registro, che è già il giorno nel fuso della casa (ADR-050). */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/**
 * Il primo giorno della finestra di `months` mesi che finisce nel mese di `today` (`YYYY-MM-DD`,
 * il giorno della casa): con 1 è il primo del mese in corso, con 6 sono i cinque precedenti e questo.
 */
export function windowStart(today: string, months: number): string {
  const [year, month] = today.split("-").map(Number) as [number, number];
  const index = year * 12 + (month - 1) - (months - 1);
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return `${String(y)}-${String(m).padStart(2, "0")}-01`;
}

/** Sei decimali: la precisione di `cost_usd`, e quella con cui si confronta col tetto. */
export function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

export function mean(values: readonly number[]): number {
  return values.length === 0 ? 0 : round6(values.reduce((a, b) => a + b, 0) / values.length);
}

/** Con un numero pari di valori, la media dei due centrali. */
export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 === 1 ? sorted[mid] : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  return round6(value ?? 0);
}

/** Il rango più vicino: il valore sotto cui sta il 90% degli altri. Vuoto → 0. */
export function p90(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return round6(sorted[Math.max(0, Math.ceil(0.9 * sorted.length) - 1)] ?? 0);
}

/** Una riga già raggruppata per gosino, mese e modello. */
export interface SpendByModel {
  gosinoId: string;
  /** `YYYY-MM` */
  month: string;
  model: string;
  costUsd: number;
}

export interface MonthSummary {
  month: string;
  /** i gosini con almeno una riga nel mese */
  gosini: number;
  totalUsd: number;
  meanUsd: number;
  medianUsd: number;
  p90Usd: number;
  maxUsd: number;
  byCategory: Record<CostCategory, number>;
  perGosino: { gosinoId: string; totalUsd: number }[];
}

function emptyByCategory(): Record<CostCategory, number> {
  return { chat: 0, voice: 0, embeddings: 0, dictation: 0, vision: 0, other: 0 };
}

/** Un riepilogo per mese, dal più recente. Mai un mese senza righe: non c'è niente da dire. */
export function summariseMonths(rows: readonly SpendByModel[], models: ConfiguredModels): MonthSummary[] {
  const months = new Map<string, { perGosino: Map<string, number>; byCategory: Record<CostCategory, number> }>();
  for (const row of rows) {
    const bucket = months.get(row.month) ?? { perGosino: new Map<string, number>(), byCategory: emptyByCategory() };
    bucket.perGosino.set(row.gosinoId, (bucket.perGosino.get(row.gosinoId) ?? 0) + row.costUsd);
    bucket.byCategory[categoryOf(row.model, models)] += row.costUsd;
    months.set(row.month, bucket);
  }
  return [...months.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([month, bucket]) => {
      const perGosino = [...bucket.perGosino.entries()]
        .map(([gosinoId, totalUsd]) => ({ gosinoId, totalUsd: round6(totalUsd) }))
        .sort((a, b) => b.totalUsd - a.totalUsd);
      const totals = perGosino.map((entry) => entry.totalUsd);
      const byCategory = emptyByCategory();
      for (const key of Object.keys(byCategory) as CostCategory[]) byCategory[key] = round6(bucket.byCategory[key]);
      return {
        month,
        gosini: perGosino.length,
        totalUsd: round6(totals.reduce((a, b) => a + b, 0)),
        meanUsd: mean(totals),
        medianUsd: median(totals),
        p90Usd: p90(totals),
        maxUsd: totals.length === 0 ? 0 : Math.max(...totals),
        byCategory,
        perGosino,
      };
    });
}

/** Il totale di un giorno della casa (tutte le creature insieme: il tetto è della casa). */
export interface DaySpend {
  date: string;
  costUsd: number;
}

export interface CapReport {
  month: string;
  /** i giorni del mese in cui la casa ha toccato il tetto */
  cappedDays: string[];
  threshold: number;
  /** vero quando i giorni a tetto sono almeno la soglia */
  alert: boolean;
}

/**
 * Un giorno è «a tetto» se la spesa ha raggiunto il tetto della casa: è la stessa condizione per cui
 * il salvadanaio smette di rispondere (`spent < budget`, in `llmClient`), vista da fuori. Un giorno
 * senza spesa non è mai a tetto, nemmeno con tetto zero.
 */
export function capReports(days: readonly DaySpend[], dailyCapUsd: number, threshold: number): CapReport[] {
  const perDay = new Map<string, number>();
  for (const day of days) perDay.set(day.date, (perDay.get(day.date) ?? 0) + day.costUsd);
  const byMonth = new Map<string, string[]>();
  for (const [date, spent] of [...perDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (spent > 0 && round6(spent) >= round6(dailyCapUsd)) {
      const month = monthOf(date);
      byMonth.set(month, [...(byMonth.get(month) ?? []), date]);
    }
  }
  return [...byMonth.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([month, cappedDays]) => ({ month, cappedDays, threshold, alert: cappedDays.length >= threshold }));
}
