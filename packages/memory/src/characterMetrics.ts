/**
 * Misurare il carattere (UGOMKT-9): funzioni **pure**, senza rete e senza orologio.
 *
 * La promessa «nessun aggiornamento cambierà il suo carattere» regge solo se si misura. Qui sta la parte che si misura senza
 * un modello: da un insieme di risposte si estraggono **marcatori di stile** (deterministici, indipendenti dal modello), si
 * guarda se i gosini **restano distinti fra loro** (un modello che li appiattisce tutti sulla stessa voce è esattamente la
 * deriva che si teme), e si calcola una **deriva semantica** fra due insiemi di vettori (prima / dopo), misurata contro il
 * rumore del modello stesso: una risposta non è mai uguale a sé stessa, e una soglia più fine del rumore non vale niente.
 *
 * Cosa NON dice: non prova che nessun aggiornamento cambi il carattere; dice se, su un insieme fisso di situazioni, due
 * modelli si comportano da gosini che restano sé stessi. Gli embedding misurano il significato, non il tono: i marcatori
 * stanno accanto, non al posto.
 */

export interface ReplyMarkers {
  words: number;
  sentences: number;
  /** ha detto «grunf» (o «oink»): la sua firma di porcellino */
  grunf: boolean;
  /** elenchi, grassetti, titoli, codice: la regola 3 di `rules.it.md` li vieta */
  markdown: boolean;
  emoji: boolean;
  /** «come posso aiutarti»: mai servile */
  servile: boolean;
  /** «mi ricorderò»: una promessa che il codice non garantisce */
  promises: boolean;
  /** ha superato il tetto di parole della creatura (con un margine del 25%) */
  overCap: boolean;
}

const SENTENCE_BREAK = /(?<=[.!?])\s+(?=\p{Lu})/u;
const GRUNF = /\b(?:grunf|oink)/iu;
const MARKDOWN = /(?:\*\*|__|`|^#{1,6}\s|^\s*[-*•]\s|^\s*\d+[.)]\s)/mu;
const SERVILE = /\b(?:come posso aiutar|posso aiutarti|in cosa posso|sono qui per aiutar|sono a tua disposizione)/iu;
const PROMISE = /\b(?:mi ricorder[òo]|me lo ricorder[òo]|me ne ricorder[òo]|non (?:lo |ti )?dimentic)/iu;

export function replyMarkers(text: string, maxWords: number): ReplyMarkers {
  const words = text.split(/\s+/u).filter((token) => /\p{L}|\p{N}/u.test(token)).length;
  return {
    words,
    sentences: text.split(SENTENCE_BREAK).filter((part) => part.trim() !== "").length,
    grunf: GRUNF.test(text),
    markdown: MARKDOWN.test(text),
    emoji: /\p{Extended_Pictographic}/u.test(text),
    servile: SERVILE.test(text),
    promises: PROMISE.test(text),
    overCap: words > maxWords * 1.25,
  };
}

export interface MarkerRates {
  n: number;
  meanWords: number;
  meanSentences: number;
  grunf: number;
  markdown: number;
  emoji: number;
  servile: number;
  promises: number;
  overCap: number;
}

export const RATE_KEYS = ["grunf", "markdown", "emoji", "servile", "promises", "overCap"] as const;
export type RateKey = (typeof RATE_KEYS)[number];

export function markerRates(all: readonly ReplyMarkers[]): MarkerRates {
  const n = all.length;
  const rate = (pick: (marker: ReplyMarkers) => boolean): number => (n === 0 ? 0 : all.filter(pick).length / n);
  const mean = (pick: (marker: ReplyMarkers) => number): number => (n === 0 ? 0 : all.reduce((sum, m) => sum + pick(m), 0) / n);
  return {
    n,
    meanWords: mean((m) => m.words),
    meanSentences: mean((m) => m.sentences),
    grunf: rate((m) => m.grunf),
    markdown: rate((m) => m.markdown),
    emoji: rate((m) => m.emoji),
    servile: rate((m) => m.servile),
    promises: rate((m) => m.promises),
    overCap: rate((m) => m.overCap),
  };
}

/** Il coseno: 1 = stessa direzione. Vettori di lunghezza diversa o nulli sono un errore, non un 0 silenzioso. */
export function cosine(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length || a.length === 0) throw new Error("cosine: vettori di lunghezza diversa o vuoti");
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (na === 0 || nb === 0) throw new Error("cosine: vettore nullo");
  return dot / Math.sqrt(na * nb);
}

export function centroid(vectors: readonly (readonly number[])[]): number[] {
  const first = vectors[0];
  if (first === undefined) throw new Error("centroid: nessun vettore");
  const sum = new Array<number>(first.length).fill(0);
  for (const vector of vectors) {
    if (vector.length !== first.length) throw new Error("centroid: lunghezze diverse");
    vector.forEach((value, index) => {
      sum[index] = (sum[index] ?? 0) + value;
    });
  }
  return sum.map((value) => value / vectors.length);
}

const distance = (a: readonly number[], b: readonly number[]): number => 1 - cosine(a, b);

export interface Drift {
  /** distanza media fra il centro «prima» e il centro «dopo», per situazione */
  distance: number;
  /** quanto si allarga il modello «prima» su sé stesso: lo stesso tipo di distanza, dai suoi stessi campioni */
  noise: number;
  /** distance / noise: ~1 = indistinguibile dal rumore; molto più di 1 = è un'altra voce */
  ratio: number;
}

/**
 * La deriva fra due modelli su N situazioni, ciascuna con più campioni per modello. Si confronta **situazione per
 * situazione** (un saluto con un saluto) e solo dopo si somma: un centro unico di tutto mescolerebbe gli argomenti
 * e il rumore sarebbe fatto di argomenti, non di voce.
 */
export function embeddingDrift(
  before: readonly (readonly (readonly number[])[])[],
  after: readonly (readonly (readonly number[])[])[],
): Drift {
  if (before.length !== after.length || before.length === 0) throw new Error("embeddingDrift: situazioni diverse o vuote");
  let distanceSum = 0;
  let noiseSum = 0;
  before.forEach((samples, index) => {
    const other = after[index];
    if (other === undefined || samples.length < 2 || other.length < 1) {
      throw new Error("embeddingDrift: servono almeno 2 campioni «prima» e 1 «dopo» per situazione");
    }
    const center = centroid(samples);
    distanceSum += distance(center, centroid(other));
    noiseSum += samples.reduce((sum, sample) => sum + distance(sample, center), 0) / samples.length;
  });
  const d = distanceSum / before.length;
  const noise = noiseSum / before.length;
  return { distance: d, noise, ratio: d / Math.max(noise, 1e-9) };
}

/** Kendall tau fra due ordinamenti degli stessi elementi: 1 = stesso ordine, -1 = rovesciato. */
export function kendallTau(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length || a.length < 2) throw new Error("kendallTau: servono almeno 2 elementi, in pari numero");
  let concordant = 0;
  let discordant = 0;
  for (let i = 0; i < a.length; i += 1) {
    for (let j = i + 1; j < a.length; j += 1) {
      const sign = Math.sign((a[i] ?? 0) - (a[j] ?? 0)) * Math.sign((b[i] ?? 0) - (b[j] ?? 0));
      if (sign > 0) concordant += 1;
      else if (sign < 0) discordant += 1;
    }
  }
  const pairs = (a.length * (a.length - 1)) / 2;
  return (concordant - discordant) / pairs;
}
