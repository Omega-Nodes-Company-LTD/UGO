import { describe, expect, it } from "vitest";
import { houseMargin, installationMargin, previousMonth } from "./margin.js";

/**
 * I numeri sono di PROVA (prezzo 30 €, cambio 0,5), scelti perché il conto si faccia a mente: 12 $ di spesa
 * sono 6 €, e su 30 € di ricavo atteso restano 24 €. NON sono né il prezzo né il cambio del progetto.
 */
const base = { planPriceEur: 30, subscriptionStatus: "active", costUsd: 12, eurPerUsd: 0.5 } as const;

describe("houseMargin", () => {
  it("abbonamento attivo: ricavo atteso = prezzo, costo in euro, margine e percentuale", () => {
    expect(houseMargin(base)).toEqual({
      state: "ok",
      planPriceEur: 30,
      expectedRevenueEur: 30,
      costEur: 6,
      marginEur: 24,
      marginPct: 80,
    });
  });

  it("solo `active` porta ricavo: prova, sospeso, annullato e nessuno valgono 0 e il margine è il costo cambiato di segno", () => {
    for (const subscriptionStatus of ["none", "trial", "suspended", "cancelled"] as const) {
      expect(houseMargin({ ...base, subscriptionStatus }), subscriptionStatus).toEqual({
        state: "not_active",
        planPriceEur: 30,
        expectedRevenueEur: 0,
        costEur: 6,
        marginEur: -6,
        marginPct: null, // ricavo 0: nessuna percentuale, mai una divisione per zero
      });
    }
  });

  it("margine negativo: la spesa supera il prezzo", () => {
    expect(houseMargin({ ...base, costUsd: 100 })).toMatchObject({ state: "ok", costEur: 50, marginEur: -20, marginPct: -66.7 });
  });

  it("senza piano non calcola il margine (ma il costo, se c'è il cambio, sì)", () => {
    expect(houseMargin({ ...base, planPriceEur: null })).toEqual({
      state: "no_plan",
      planPriceEur: null,
      expectedRevenueEur: 0,
      costEur: 6,
      marginEur: null,
      marginPct: null,
    });
  });

  it("senza cambio non calcola né costo in euro né margine, e dice quale manca", () => {
    expect(houseMargin({ ...base, eurPerUsd: null })).toMatchObject({
      state: "no_rate",
      costEur: null,
      marginEur: null,
      expectedRevenueEur: 30,
    });
  });

  it("senza piano e senza cambio: non c'è nulla da dire oltre a «manca il piano»", () => {
    expect(houseMargin({ ...base, planPriceEur: null, eurPerUsd: null })).toMatchObject({ state: "no_plan", marginEur: null, costEur: null });
  });

  it("spesa zero: il margine è il prezzo intero", () => {
    expect(houseMargin({ ...base, costUsd: 0 })).toMatchObject({ state: "ok", costEur: 0, marginEur: 30, marginPct: 100 });
  });

  it("il cambio conta: lo stesso costo con un cambio doppio dà un altro margine (mutazione)", () => {
    expect(houseMargin({ ...base, eurPerUsd: 1 }).marginEur).toBe(18);
    expect(houseMargin({ ...base, eurPerUsd: 0.5 }).marginEur).toBe(24);
  });
});

describe("installationMargin", () => {
  const paying = (costUsd: number) => houseMargin({ ...base, costUsd });
  const idle = houseMargin({ ...base, subscriptionStatus: "trial", costUsd: 8 }); // costo 4 €, ricavo 0
  const noPlan = houseMargin({ ...base, planPriceEur: null });

  it("somma ricavi e costi delle case calcolabili; la prova porta il suo costo senza ricavo", () => {
    // due paganti (24 € e 28 € di margine) e una casa in prova che costa 4 €: ricavo 60, costo 6 + 2 + 4 = 12
    const result = installationMargin([paying(12), paying(4), idle]);
    expect(result).toMatchObject({ houses: 3, computable: 3, expectedRevenueEur: 60, costEur: 12, marginEur: 48, housesInLoss: 1 });
  });

  it("minimo, mediana e massimo sono solo delle case paganti, e senza id", () => {
    const result = installationMargin([paying(12), paying(4), paying(100), idle]);
    // margini: 24, 28, −20
    expect(result.perHouse).toEqual({ min: -20, median: 24, max: 28 });
  });

  it("una casa senza piano non entra nei conti, ma è contata tra le case", () => {
    const result = installationMargin([paying(12), noPlan]);
    expect(result).toMatchObject({ houses: 2, computable: 1, expectedRevenueEur: 30, costEur: 6, marginEur: 24 });
  });

  it("nessuna casa calcolabile: tutto a zero e nessuna distribuzione inventata", () => {
    expect(installationMargin([noPlan])).toMatchObject({ computable: 0, expectedRevenueEur: 0, costEur: 0, marginEur: 0, perHouse: null });
    expect(installationMargin([])).toMatchObject({ houses: 0, perHouse: null });
  });
});

describe("previousMonth", () => {
  it("il mese prima, anche a cavallo d'anno", () => {
    expect(previousMonth("2026-12")).toBe("2026-11");
    expect(previousMonth("2026-01")).toBe("2025-12");
    expect(previousMonth("2026-03")).toBe("2026-02");
  });
});
