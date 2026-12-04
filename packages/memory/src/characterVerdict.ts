import { z } from "zod";
import { kendallTau, RATE_KEYS, type Drift, type MarkerRates } from "./characterMetrics.js";

/**
 * Il verdetto sul cambio di modello (UGOMKT-9): funzione **pura**. Prende ciò che si è misurato sul modello approvato e
 * sul candidato e dice se il carattere ha derivato oltre la soglia, e **perché** (un elenco di motivi, mai un numero solo).
 *
 * Le soglie non sono scritte qui: vengono dal file di calibrazione, ricavate dal rumore del modello approvato contro sé
 * stesso PRIMA di guardare un candidato (la regola del banco della memoria: i pavimenti salgono, non scendono, e non si
 * adattano al modello di oggi). Un verdetto senza soglie calibrate non si dà: `thresholds` è obbligatorio.
 */

export interface Thresholds {
  /** deriva semantica massima, in unità di rumore (distance / noise) */
  maxDriftRatio: number;
  /** variazione assoluta massima del tasso di un marcatore (0..1), per ciascuno dei marcatori */
  maxRateDelta: number;
  /** variazione massima della lunghezza media, in parole, per gosino */
  maxWordsDelta: number;
  /** concordanza minima dell'ordine dei gosini per lunghezza (Kendall tau, -1..1) */
  minOrderTau: number;
  /** quanto della distanza fra il più loquace e il meno loquace deve restare: candidato / approvato */
  minSpreadRatio: number;
}

export interface ArchetypeMeasure {
  name: string;
  approved: MarkerRates;
  candidate: MarkerRates;
  drift: Drift;
}

export interface Verdict {
  ok: boolean;
  /** un motivo per ogni soglia superata; vuoto se ok. Contiene nomi di gosini e numeri, mai testo delle risposte. */
  reasons: string[];
}

const fmt = (value: number): string => value.toFixed(2);

/** «Esattamente alla soglia passa»: 0.8 - 0.5 in virgola mobile è 0.30000000000000004, e non deve bloccare. */
const EPSILON = 1e-9;
const exceeds = (value: number, limit: number): boolean => value - limit > EPSILON;

export function characterVerdict(measures: readonly ArchetypeMeasure[], thresholds: Thresholds): Verdict {
  if (measures.length < 2) throw new Error("characterVerdict: servono almeno 2 gosini per dire se restano distinti");
  const reasons: string[] = [];

  for (const measure of measures) {
    if (exceeds(measure.drift.ratio, thresholds.maxDriftRatio)) {
      reasons.push(`${measure.name}: deriva semantica ${fmt(measure.drift.ratio)} > ${fmt(thresholds.maxDriftRatio)} volte il rumore`);
    }
    for (const key of RATE_KEYS) {
      const delta = Math.abs(measure.candidate[key] - measure.approved[key]);
      if (exceeds(delta, thresholds.maxRateDelta)) {
        reasons.push(`${measure.name}: il tasso di «${key}» è cambiato di ${fmt(delta)} > ${fmt(thresholds.maxRateDelta)}`);
      }
    }
    const wordsDelta = Math.abs(measure.candidate.meanWords - measure.approved.meanWords);
    if (exceeds(wordsDelta, thresholds.maxWordsDelta)) {
      reasons.push(`${measure.name}: la lunghezza media è cambiata di ${fmt(wordsDelta)} parole > ${fmt(thresholds.maxWordsDelta)}`);
    }
  }

  const approvedWords = measures.map((m) => m.approved.meanWords);
  const candidateWords = measures.map((m) => m.candidate.meanWords);
  const tau = kendallTau(approvedWords, candidateWords);
  if (exceeds(thresholds.minOrderTau, tau)) {
    reasons.push(`l'ordine dei gosini per lunghezza non regge: concordanza ${fmt(tau)} < ${fmt(thresholds.minOrderTau)}`);
  }
  const spread = (values: readonly number[]): number => Math.max(...values) - Math.min(...values);
  const approvedSpread = spread(approvedWords);
  if (approvedSpread > 0) {
    const kept = spread(candidateWords) / approvedSpread;
    if (exceeds(thresholds.minSpreadRatio, kept)) {
      reasons.push(`i gosini si appiattiscono: resta il ${fmt(kept)} della distanza fra il più e il meno loquace (minimo ${fmt(thresholds.minSpreadRatio)})`);
    }
  }
  return { ok: reasons.length === 0, reasons };
}

/**
 * Il file delle soglie (`tests/character/thresholds.json`), letto con uno schema stretto. Una soglia **calibrata** che non
 * potrebbe mai far fallire niente (un tasso massimo di 1, un ordine minimo di -1…) o che farebbe fallire tutto (zero) non è
 * una soglia: è un modo di spegnere il controllo con una modifica che sembra un numero. Si rifiuta qui, in una funzione pura.
 */
const thresholdsSchema = z.object({
  maxDriftRatio: z.number().positive(),
  maxRateDelta: z.number().positive().lt(1),
  maxWordsDelta: z.number().positive(),
  minOrderTau: z.number().gt(-1).max(1),
  minSpreadRatio: z.number().positive().max(1),
});

const thresholdsFileSchema = z.object({
  status: z.enum(["uncalibrated", "calibrated"]),
  thresholds: z.object({
    maxDriftRatio: z.number(),
    maxRateDelta: z.number(),
    maxWordsDelta: z.number(),
    minOrderTau: z.number(),
    minSpreadRatio: z.number(),
  }),
});

export type ThresholdsFile =
  | { status: "uncalibrated" }
  | { status: "calibrated"; thresholds: Thresholds };

export function parseThresholdsFile(raw: unknown): ThresholdsFile {
  const file = thresholdsFileSchema.parse(raw);
  if (file.status === "uncalibrated") return { status: "uncalibrated" };
  const parsed = thresholdsSchema.safeParse(file.thresholds);
  if (!parsed.success) {
    const where = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`soglie «calibrated» non valide (${where}): una soglia che non può mai far fallire niente, o che fa fallire tutto, non è calibrata`);
  }
  return { status: "calibrated", thresholds: parsed.data };
}
