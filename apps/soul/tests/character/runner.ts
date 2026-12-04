import {
  embeddingDrift,
  markerRates,
  replyMarkers,
  type ArchetypeMeasure,
  type ChatLlm,
  type EmbeddingsClient,
  type ReplyMarkers,
} from "@ugo/memory";
import { dynamicSystemFor, GOSINI, SITUATIONS, type Gosino } from "./scenarios.js";

/**
 * Raccoglie le risposte di un modello su tutto il corpus (UGOMKT-9) e le misura. Regola 6: il testo delle risposte
 * **non esce mai da qui**: né nei log né nei messaggi d'errore. Escono conteggi, nomi di gosini e numeri.
 */

export interface Collected {
  /** per gosino, per situazione: i campioni (vettori) e i marcatori */
  vectors: number[][][][];
  markers: ReplyMarkers[][];
}

/**
 * Un guasto di rete non è un cambio di carattere: si riprova (3 volte, con una pausa che cresce) e solo dopo si
 * smette. Non si riprova ciò che il modello ha DETTO (una risposta vuota o del salvadanaio): quello è un dato.
 */
async function retrying<T>(what: string, work: () => Promise<T>): Promise<T> {
  let last: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await work();
    } catch (error) {
      last = error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 3_000));
    }
  }
  throw new Error(`${what}: la rete o il fornitore non rispondono dopo 3 tentativi (${last instanceof Error ? last.message : "errore"})`);
}

export async function collect(
  llm: ChatLlm,
  embedder: EmbeddingsClient,
  samples: number,
  gosini: readonly Gosino[] = GOSINI,
): Promise<Collected> {
  const vectors: number[][][][] = [];
  const markers: ReplyMarkers[][] = [];
  for (const gosino of gosini) {
    const perSituation: number[][][] = [];
    const perMarkers: ReplyMarkers[] = [];
    for (const situation of SITUATIONS) {
      const texts: string[] = [];
      for (let i = 0; i < samples; i += 1) {
        const result = await retrying(`${gosino.name}/${situation.id}`, () =>
          llm.chat({
            channel: "home",
            dynamicSystem: dynamicSystemFor(gosino, situation),
            userText: situation.userText,
          }),
        );
        // una risposta del salvadanaio o vuota non è una risposta del modello: non si misura, si dice
        if (result.degraded) throw new Error(`${gosino.name}/${situation.id}: il salvadanaio ha risposto al posto del modello`);
        if (result.text.trim() === "") throw new Error(`${gosino.name}/${situation.id}: il modello ha risposto vuoto`);
        texts.push(result.text);
        perMarkers.push(replyMarkers(result.text, gosino.character.maxWords));
      }
      perSituation.push(await retrying(`${gosino.name}/${situation.id} (embedding)`, () => embedder.embed(texts)));
    }
    vectors.push(perSituation);
    markers.push(perMarkers);
  }
  return { vectors, markers };
}

/** Confronta due raccolte (approvato, candidato) gosino per gosino. */
export function measureAll(
  approved: Collected,
  candidate: Collected,
  gosini: readonly Gosino[] = GOSINI,
): ArchetypeMeasure[] {
  return gosini.map((gosino, index) => {
    const a = approved.vectors[index];
    const c = candidate.vectors[index];
    const am = approved.markers[index];
    const cm = candidate.markers[index];
    if (a === undefined || c === undefined || am === undefined || cm === undefined) throw new Error("raccolte incomplete");
    return { name: gosino.name, approved: markerRates(am), candidate: markerRates(cm), drift: embeddingDrift(a, c) };
  });
}

/** Una riga di soli numeri per gosino: niente testo delle risposte (regola 6). */
export function summary(measures: readonly ArchetypeMeasure[]): string {
  return measures
    .map((m) => {
      const rates = `grunf ${m.approved.grunf.toFixed(2)}→${m.candidate.grunf.toFixed(2)} md ${m.approved.markdown.toFixed(2)}→${m.candidate.markdown.toFixed(2)} serv ${m.approved.servile.toFixed(2)}→${m.candidate.servile.toFixed(2)} oltre-tetto ${m.approved.overCap.toFixed(2)}→${m.candidate.overCap.toFixed(2)}`;
      return `  ${m.name.padEnd(11)} parole ${m.approved.meanWords.toFixed(1)}→${m.candidate.meanWords.toFixed(1)} · deriva ${m.drift.ratio.toFixed(2)}x (dist ${m.drift.distance.toFixed(3)}, rumore ${m.drift.noise.toFixed(3)}) · ${rates}`;
    })
    .join("\n");
}
