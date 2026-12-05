import { describe, expect, it } from "vitest";
import { typicalGosinoReadiness, type ReadinessInput } from "./hungerReadiness.js";

/** Numeri di PROVA per esercitare la funzione: non sono il prezzo del progetto né un costo misurato. */
const base: ReadinessInput = { gosinoMonths: 5, minGosinoMonths: 3, p90CostUsd: 2, eurPerUsd: 0.5, basePlanPriceEur: 10 };

describe("typicalGosinoReadiness", () => {
  it("con campione, prezzo e cambio dice quanto del piano consuma il tipico, e se ci sta", () => {
    expect(typicalGosinoReadiness(base)).toEqual({ demonstrated: true, covered: true, costEur: 1, priceEur: 10, costShare: 0.1 });
  });

  it("estremo: costo esattamente uguale al prezzo ci sta; appena sopra no", () => {
    expect(typicalGosinoReadiness({ ...base, p90CostUsd: 20 })).toMatchObject({ demonstrated: true, covered: true, costShare: 1 });
    expect(typicalGosinoReadiness({ ...base, p90CostUsd: 20.01 })).toMatchObject({ demonstrated: true, covered: false });
  });

  it("rifiuta di dimostrare sotto il campione minimo, e dice quanti ne mancano", () => {
    const result = typicalGosinoReadiness({ ...base, gosinoMonths: 2 });
    if (result.demonstrated) throw new Error("non doveva dimostrare");
    expect(result.reasons.join(" ")).toContain("2 gosino-mesi misurati, il minimo è 3");
  });

  it("senza prezzo del piano base o senza cambio non dimostra niente e li elenca tutti insieme", () => {
    const result = typicalGosinoReadiness({ ...base, basePlanPriceEur: null, eurPerUsd: null });
    if (result.demonstrated) throw new Error("non doveva dimostrare");
    expect(result.reasons).toHaveLength(2);
  });

  it("un prezzo zero o negativo non è un prezzo (e non divide per zero)", () => {
    expect(typicalGosinoReadiness({ ...base, basePlanPriceEur: 0 }).demonstrated).toBe(false);
    expect(typicalGosinoReadiness({ ...base, basePlanPriceEur: -5 }).demonstrated).toBe(false);
  });

  it("un costo non valido (NaN, infinito, negativo) non si trasforma in una dimostrazione", () => {
    for (const p90CostUsd of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      expect(typicalGosinoReadiness({ ...base, p90CostUsd }).demonstrated, String(p90CostUsd)).toBe(false);
    }
  });
});
