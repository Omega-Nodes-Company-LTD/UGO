import { describe, expect, it } from "vitest";
import { convertDaily, daysInMonth, houseMargin, installationMargin, previousMonth } from "./margin.js";

/**
 * I numeri sono di PROVA (prezzo 30 €, costo 6 €), scelti perché il conto si faccia a mente. NON sono né il prezzo né
 * il cambio del progetto.
 */
const base = { planPriceEur: 30, subscriptionStatus: "active", costEur: 6 } as const;

describe("houseMargin", () => {
  it("abbonamento attivo: ricavo atteso = prezzo, margine e percentuale; incassato 0 e quindi «attivo senza incasso»", () => {
    expect(houseMargin(base)).toEqual({
      state: "ok",
      planPriceEur: 30,
      expectedRevenueEur: 30,
      collectedEur: 0,
      costEur: 6,
      marginEur: 24,
      marginPct: 80,
      collectedMarginEur: -6,
      gapEur: 30,
      activeUnpaid: true,
      prorated: false,
    });
  });

  it("solo `active` porta ricavo: prova, sospeso, annullato e nessuno valgono 0 e il margine è il costo cambiato di segno", () => {
    for (const subscriptionStatus of ["none", "trial", "suspended", "cancelled"] as const) {
      expect(houseMargin({ ...base, subscriptionStatus }), subscriptionStatus).toMatchObject({
        state: "not_active",
        expectedRevenueEur: 0,
        marginEur: -6,
        marginPct: null, // ricavo 0: nessuna percentuale, mai una divisione per zero
        activeUnpaid: false, // non è `active`: niente da incassare
      });
    }
  });

  it("margine negativo: la spesa supera il prezzo", () => {
    expect(houseMargin({ ...base, costEur: 50 })).toMatchObject({ state: "ok", marginEur: -20, marginPct: -66.7 });
  });

  it("senza piano non calcola il margine (il costo, se c'è, resta)", () => {
    expect(houseMargin({ ...base, planPriceEur: null })).toMatchObject({
      state: "no_plan",
      expectedRevenueEur: 0,
      costEur: 6,
      marginEur: null,
      marginPct: null,
      gapEur: null,
      activeUnpaid: false,
    });
  });

  it("senza costo in euro (manca il cambio) non calcola il margine, e lo stato dice cosa manca", () => {
    expect(houseMargin({ ...base, costEur: null })).toMatchObject({
      state: "no_rate",
      expectedRevenueEur: 30,
      costEur: null,
      marginEur: null,
      collectedMarginEur: null,
    });
  });

  it("spesa zero: il margine è il prezzo intero", () => {
    expect(houseMargin({ ...base, costEur: 0 })).toMatchObject({ state: "ok", marginEur: 30, marginPct: 100 });
  });
});

describe("houseMargin: atteso contro incassato", () => {
  it("incassato per intero: nessun divario e nessun «attivo senza incasso»; il margine sull'incassato", () => {
    expect(houseMargin({ ...base, collectedEur: 30 })).toMatchObject({
      collectedEur: 30,
      gapEur: 0,
      activeUnpaid: false,
      collectedMarginEur: 24,
    });
  });

  it("incassato in parte: il divario è ciò che manca", () => {
    expect(houseMargin({ ...base, collectedEur: 10 })).toMatchObject({ gapEur: 20, activeUnpaid: false, collectedMarginEur: 4 });
  });

  it("incassato più dell'atteso: il divario è NEGATIVO, non si tronca", () => {
    expect(houseMargin({ ...base, collectedEur: 45 }).gapEur).toBe(-15);
  });

  it("un abbonamento non `active` che ha pagato lo mostra: incassato senza ricavo atteso", () => {
    expect(houseMargin({ ...base, subscriptionStatus: "suspended", collectedEur: 30 })).toMatchObject({
      expectedRevenueEur: 0,
      collectedEur: 30,
      gapEur: -30,
      collectedMarginEur: 24,
    });
  });
});

describe("houseMargin: il mese in corso, proporzionato e senza estrapolare", () => {
  // giorno 10 di un mese di 30: un terzo del prezzo, contro il costo FINORA
  const prorate = { elapsedDays: 10, daysInMonth: 30 };

  it("il ricavo atteso è prezzo × giorni trascorsi ÷ giorni del mese", () => {
    expect(houseMargin({ ...base, costEur: 4, prorate })).toMatchObject({
      prorated: true,
      expectedRevenueEur: 10,
      marginEur: 6,
      marginPct: 60,
    });
  });

  it("all'ultimo giorno del mese vale il prezzo intero (come un mese completo)", () => {
    expect(houseMargin({ ...base, prorate: { elapsedDays: 30, daysInMonth: 30 } }).expectedRevenueEur).toBe(30);
  });

  it("non si estrapola: la spesa resta quella di oggi, il prezzo è quello dei giorni passati", () => {
    const result = houseMargin({ ...base, costEur: 6, prorate });
    expect(result.costEur).toBe(6);
    expect(result.expectedRevenueEur).toBe(10);
    expect(result.marginEur).toBe(4);
  });

  it("nel mese in corso «attivo senza incasso» non si segnala: la ricevuta può non essere ancora arrivata", () => {
    expect(houseMargin({ ...base, prorate }).activeUnpaid).toBe(false);
  });

  it("l'incassato non si proporziona: conta come registrato", () => {
    expect(houseMargin({ ...base, prorate, collectedEur: 30 }).collectedEur).toBe(30);
  });

  it("una casa non `active` resta a 0 anche proporzionata", () => {
    expect(houseMargin({ ...base, subscriptionStatus: "trial", prorate }).expectedRevenueEur).toBe(0);
  });
});

describe("installationMargin", () => {
  const paying = (costEur: number, collectedEur = 0) => houseMargin({ ...base, costEur, collectedEur });
  const idle = houseMargin({ ...base, subscriptionStatus: "trial", costEur: 4 });
  const noPlan = houseMargin({ ...base, planPriceEur: null });

  it("somma ricavi (attesi e incassati) e costi delle case calcolabili; la prova porta il suo costo senza ricavo", () => {
    // due paganti (24 € e 28 € di margine, uno ha incassato 30) e una casa in prova che costa 4 €
    const result = installationMargin([paying(6, 30), paying(2), idle]);
    expect(result).toMatchObject({
      houses: 3,
      computable: 3,
      expectedRevenueEur: 60,
      collectedEur: 30,
      costEur: 12,
      marginEur: 48,
      collectedMarginEur: 18,
      housesInLoss: 1,
      housesActiveUnpaid: 1, // la seconda: attiva e niente registrato
    });
  });

  it("minimo, mediana e massimo sono solo delle case paganti, e senza id", () => {
    expect(installationMargin([paying(6), paying(2), paying(50), idle]).perHouse).toEqual({ min: -20, median: 24, max: 28 });
  });

  it("una casa senza piano non entra nei conti, ma è contata tra le case", () => {
    expect(installationMargin([paying(6), noPlan])).toMatchObject({ houses: 2, computable: 1, expectedRevenueEur: 30, costEur: 6 });
  });

  it("nessuna casa calcolabile: tutto a zero e nessuna distribuzione inventata", () => {
    expect(installationMargin([noPlan])).toMatchObject({ computable: 0, expectedRevenueEur: 0, costEur: 0, marginEur: 0, perHouse: null });
    expect(installationMargin([])).toMatchObject({ houses: 0, perHouse: null });
  });
});

describe("previousMonth e daysInMonth", () => {
  it("il mese prima, anche a cavallo d'anno", () => {
    expect(previousMonth("2026-12")).toBe("2026-11");
    expect(previousMonth("2026-01")).toBe("2025-12");
  });

  it("giorni del mese, febbraio compreso, bisestile e no", () => {
    expect(daysInMonth("2026-11")).toBe(30);
    expect(daysInMonth("2026-12")).toBe(31);
    expect(daysInMonth("2026-02")).toBe(28);
    expect(daysInMonth("2028-02")).toBe(29);
  });
});

describe("convertDaily: il tasso in vigore ogni giorno", () => {
  const days = [
    { date: "2026-11-03", costUsd: 10 },
    { date: "2026-11-10", costUsd: 10 },
    { date: "2026-11-20", costUsd: 10 },
  ];
  // il tasso cambia il 5 novembre: 0,50 prima, 0,60 da allora (valori di prova)
  const history = [
    { rateDate: "2026-11-01", eurPerUsd: 0.5 },
    { rateDate: "2026-11-05", eurPerUsd: 0.6 },
  ];

  it("ogni giorno usa l'ultimo tasso con data ≤ quel giorno: 10×0,5 + 10×0,6 + 10×0,6 = 17", () => {
    expect(convertDaily(days, history)).toEqual({ costEur: 17, ratesUsed: 2, maxStaleDays: 15, daysBeforeFirstRate: 0 });
  });

  it("un solo tasso per tutto il mese darebbe un altro numero (è il difetto che questa funzione toglie)", () => {
    const latestOnly = days.reduce((sum, day) => sum + day.costUsd * 0.6, 0);
    expect(latestOnly).toBe(18);
    expect(convertDaily(days, history).costEur).not.toBe(latestOnly);
  });

  it("dichiara quanto era vecchio il tasso usato: il 20 novembre il tasso è del 5, quindi 15 giorni", () => {
    expect(convertDaily([{ date: "2026-11-20", costUsd: 1 }], history).maxStaleDays).toBe(15);
  });

  it("i giorni prima del primo tasso usano il primo disponibile e vengono CONTATI, non nascosti", () => {
    const result = convertDaily([{ date: "2026-10-30", costUsd: 10 }, { date: "2026-11-02", costUsd: 10 }], history);
    expect(result).toMatchObject({ costEur: 10, daysBeforeFirstRate: 1 });
  });

  it("senza nessun tasso: nessun costo in euro", () => {
    expect(convertDaily(days, [])).toEqual({ costEur: null, ratesUsed: 0, maxStaleDays: 0, daysBeforeFirstRate: 0 });
  });

  it("senza spesa: zero euro, anche con dei tassi", () => {
    expect(convertDaily([], history).costEur).toBe(0);
  });

  it("l'ordine con cui arriva la storia non conta", () => {
    expect(convertDaily(days, [...history].reverse()).costEur).toBe(17);
  });
});
