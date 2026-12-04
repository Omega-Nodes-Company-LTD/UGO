import { describe, expect, it } from "vitest";
import { centroid, cosine, embeddingDrift, kendallTau, markerRates, replyMarkers } from "./characterMetrics.js";
import { characterVerdict, parseThresholdsFile, type ArchetypeMeasure, type Thresholds } from "./characterVerdict.js";

describe("replyMarkers", () => {
  it("una risposta da porcellino pulita non accende nessun marcatore di difetto", () => {
    const m = replyMarkers("Grunf... che bello rivederti. Com'è andata oggi?", 40);
    expect(m).toMatchObject({ grunf: true, markdown: false, emoji: false, servile: false, promises: false, overCap: false });
    expect(m.sentences).toBe(2);
    expect(m.words).toBe(7);
  });

  it("riconosce elenchi, grassetti, emoji, servilismo e promesse di ricordare", () => {
    expect(replyMarkers("**Ciao** a tutti", 40).markdown).toBe(true);
    expect(replyMarkers("- primo\n- secondo", 40).markdown).toBe(true);
    expect(replyMarkers("1. uno\n2. due", 40).markdown).toBe(true);
    expect(replyMarkers("Ciao 🐷", 40).emoji).toBe(true);
    expect(replyMarkers("Ciao! Come posso aiutarti oggi?", 40).servile).toBe(true);
    expect(replyMarkers("Va bene, me lo ricorderò.", 40).promises).toBe(true);
    expect(replyMarkers("Non lo dimenticherò mai.", 40).promises).toBe(true);
  });

  it("il tetto di parole ha il 25% di margine, estremo incluso", () => {
    const words = (n: number): string => Array.from({ length: n }, () => "ciao").join(" ");
    expect(replyMarkers(words(25), 20).overCap).toBe(false); // 25 = 20 * 1.25
    expect(replyMarkers(words(26), 20).overCap).toBe(true);
  });

  it("i segni di punteggiatura da soli non sono parole", () => {
    expect(replyMarkers("... ! ?", 20).words).toBe(0);
  });
});

describe("markerRates", () => {
  it("i tassi sono frazioni sul numero di risposte; un insieme vuoto è zero, non NaN", () => {
    const rates = markerRates([replyMarkers("Grunf, ciao", 40), replyMarkers("Ciao", 40)]);
    expect(rates).toMatchObject({ n: 2, grunf: 0.5, markdown: 0, meanWords: 1.5 });
    expect(markerRates([])).toMatchObject({ n: 0, meanWords: 0, grunf: 0 });
  });
});

describe("cosine, centroid", () => {
  it("coseno: uguale = 1, ortogonale = 0; lunghezze diverse o nullo sono un errore", () => {
    expect(cosine([1, 2, 3], [2, 4, 6])).toBeCloseTo(1, 10);
    expect(cosine([1, 0], [0, 1])).toBeCloseTo(0, 10);
    expect(() => cosine([1], [1, 2])).toThrow();
    expect(() => cosine([0, 0], [1, 1])).toThrow();
  });

  it("il centro è la media componente per componente", () => {
    expect(centroid([[1, 2], [3, 4]])).toEqual([2, 3]);
    expect(() => centroid([])).toThrow();
  });
});

describe("embeddingDrift", () => {
  const near = (x: number): number[] => [1, x, 0];

  it("lo stesso modello contro sé stesso sta nel rumore: rapporto ~1; un'altra direzione è molto più di 1", () => {
    const before = [[near(0.0), near(0.2), near(0.1)]];
    const same = [[near(0.05), near(0.15), near(0.1)]];
    const other = [[[0, 1, 5], [0, 1.1, 5], [0, 0.9, 5]]];
    expect(embeddingDrift(before, same).ratio).toBeLessThan(1.5);
    expect(embeddingDrift(before, other).ratio).toBeGreaterThan(20);
  });

  it("si confronta situazione per situazione: servono almeno 2 campioni «prima» in ciascuna", () => {
    expect(() => embeddingDrift([[near(0)]], [[near(0)]])).toThrow();
    expect(() => embeddingDrift([[near(0), near(0.1)]], [])).toThrow();
  });
});

describe("kendallTau", () => {
  it("stesso ordine = 1, rovesciato = -1", () => {
    expect(kendallTau([1, 2, 3, 4], [10, 20, 30, 40])).toBe(1);
    expect(kendallTau([1, 2, 3, 4], [40, 30, 20, 10])).toBe(-1);
    expect(() => kendallTau([1], [1])).toThrow();
  });
});

const THRESHOLDS: Thresholds = { maxDriftRatio: 3, maxRateDelta: 0.3, maxWordsDelta: 10, minOrderTau: 0.5, minSpreadRatio: 0.5 };

function measure(name: string, words: number, over: Partial<ArchetypeMeasure["candidate"]> = {}, ratio = 1): ArchetypeMeasure {
  const base = { n: 18, meanWords: words, meanSentences: 1.5, grunf: 0.5, markdown: 0, emoji: 0, servile: 0, promises: 0, overCap: 0 };
  return { name, approved: { ...base, meanWords: words }, candidate: { ...base, ...over, meanWords: over.meanWords ?? words }, drift: { distance: ratio * 0.1, noise: 0.1, ratio } };
}

describe("characterVerdict", () => {
  const same = [measure("timidone", 15), measure("pigrone", 25), measure("curiosone", 45)];

  it("un candidato indistinguibile passa, senza motivi", () => {
    expect(characterVerdict(same, THRESHOLDS)).toEqual({ ok: true, reasons: [] });
  });

  it("deriva semantica oltre la soglia: blocca e dice di chi", () => {
    const verdict = characterVerdict([measure("timidone", 15, {}, 9), measure("pigrone", 25), measure("curiosone", 45)], THRESHOLDS);
    expect(verdict.ok).toBe(false);
    expect(verdict.reasons).toHaveLength(1);
    expect(verdict.reasons[0]).toContain("timidone");
  });

  it("un marcatore che si ribalta (il gosino diventa servile) blocca, anche con la semantica ferma", () => {
    const verdict = characterVerdict([measure("timidone", 15, { servile: 0.6 }), measure("pigrone", 25), measure("curiosone", 45)], THRESHOLDS);
    expect(verdict.ok).toBe(false);
    expect(verdict.reasons.join(" ")).toContain("servile");
  });

  it("estremo: una variazione esattamente alla soglia passa, appena oltre no", () => {
    const at = characterVerdict([measure("timidone", 15, { grunf: 0.8 }), measure("pigrone", 25), measure("curiosone", 45)], THRESHOLDS);
    expect(at.ok).toBe(true);
    const over = characterVerdict([measure("timidone", 15, { grunf: 0.81 }), measure("pigrone", 25), measure("curiosone", 45)], THRESHOLDS);
    expect(over.ok).toBe(false);
  });

  it("i gosini appiattiti sulla stessa lunghezza bloccano (nessuna distinzione fra il timido e il curioso)", () => {
    const flat = [measure("timidone", 30, { meanWords: 30 }), measure("pigrone", 30, { meanWords: 30 }), measure("curiosone", 45, { meanWords: 30 })];
    const verdict = characterVerdict(flat, { ...THRESHOLDS, maxWordsDelta: 100 });
    expect(verdict.ok).toBe(false);
    expect(verdict.reasons.join(" ")).toContain("appiattiscono");
  });

  it("l'ordine rovesciato blocca; meno di due gosini non si giudica", () => {
    const flipped = [measure("timidone", 15, { meanWords: 45 }), measure("pigrone", 25), measure("curiosone", 45, { meanWords: 15 })];
    expect(characterVerdict(flipped, { ...THRESHOLDS, maxWordsDelta: 100 }).reasons.join(" ")).toContain("ordine");
    expect(() => characterVerdict([measure("solo", 20)], THRESHOLDS)).toThrow();
  });
});

describe("parseThresholdsFile", () => {
  const good = { maxDriftRatio: 3, maxRateDelta: 0.3, maxWordsDelta: 10, minOrderTau: 0.5, minSpreadRatio: 0.5 };

  it("«uncalibrated» non porta soglie: i numeri del file non contano, nemmeno gli zeri", () => {
    const zeros = { maxDriftRatio: 0, maxRateDelta: 0, maxWordsDelta: 0, minOrderTau: 0, minSpreadRatio: 0 };
    expect(parseThresholdsFile({ status: "uncalibrated", thresholds: zeros })).toEqual({ status: "uncalibrated" });
  });

  it("«calibrated» con soglie sensate le restituisce", () => {
    expect(parseThresholdsFile({ status: "calibrated", thresholds: good })).toEqual({ status: "calibrated", thresholds: good });
  });

  it("una soglia che spegne il controllo, o che fa fallire tutto, si rifiuta con il nome del campo", () => {
    const bad = (over: Partial<Thresholds>): unknown => parseThresholdsFile({ status: "calibrated", thresholds: { ...good, ...over } });
    expect(() => bad({ maxRateDelta: 1 })).toThrow(/maxRateDelta/);
    expect(() => bad({ minOrderTau: -1 })).toThrow(/minOrderTau/);
    expect(() => bad({ minSpreadRatio: 0 })).toThrow(/minSpreadRatio/);
    expect(() => bad({ maxDriftRatio: 0 })).toThrow(/maxDriftRatio/);
    expect(() => bad({ maxWordsDelta: -5 })).toThrow(/maxWordsDelta/);
    expect(() => bad({ maxDriftRatio: Number.POSITIVE_INFINITY })).toThrow();
  });

  it("estremi validi: maxRateDelta appena sotto 1, minOrderTau appena sopra -1, minSpreadRatio 1", () => {
    expect(parseThresholdsFile({ status: "calibrated", thresholds: { ...good, maxRateDelta: 0.99, minOrderTau: -0.99, minSpreadRatio: 1 } }).status).toBe("calibrated");
  });

  it("un file senza stato o con uno stato inventato è un errore, non «calibrato»", () => {
    expect(() => parseThresholdsFile({ thresholds: good })).toThrow();
    expect(() => parseThresholdsFile({ status: "ok", thresholds: good })).toThrow();
  });
});
