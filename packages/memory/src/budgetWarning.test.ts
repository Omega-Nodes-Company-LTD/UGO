import { describe, expect, it } from "vitest";
import {
  SUBSCRIPTION_STATUSES,
  asSubscriptionStatus,
  budgetStatus,
  resolveWarning,
  warningApplies,
} from "./budgetWarning.js";

const NONE = { enabled: null, scope: null, days: null };

describe("resolveWarning: ciò che la casa non ha deciso vale il default", () => {
  it("una casa mai configurata: acceso, a tutte le installazioni, soglia dell'ambiente", () => {
    expect(resolveWarning(NONE, 3)).toEqual({ enabled: true, scope: "all_installations", days: 3 });
  });

  it("ciò che la casa ha scelto vince sul default", () => {
    expect(resolveWarning({ enabled: false, scope: "active_subscriptions", days: 5 }, 3)).toEqual({
      enabled: false,
      scope: "active_subscriptions",
      days: 5,
    });
  });

  it("un ambito sconosciuto torna al default invece di rompere la lettura", () => {
    expect(resolveWarning({ ...NONE, scope: "boh" }, 3).scope).toBe("all_installations");
  });
});

describe("warningApplies: a chi vale l'avviso", () => {
  const on = resolveWarning(NONE, 3);
  const onlyActive = resolveWarning({ ...NONE, scope: "active_subscriptions" }, 3);
  const off = resolveWarning({ ...NONE, enabled: false }, 3);

  it("a tutte le installazioni vale per ogni stato, anche per chi non ha un abbonamento", () => {
    for (const status of SUBSCRIPTION_STATUSES) expect(warningApplies(on, status)).toBe(true);
  });

  it("ristretto agli abbonamenti attivi vale solo per `active`", () => {
    expect(SUBSCRIPTION_STATUSES.filter((status) => warningApplies(onlyActive, status))).toEqual(["active"]);
  });

  it("spento non avvisa mai, con qualunque stato e qualunque ambito", () => {
    for (const status of SUBSCRIPTION_STATUSES) {
      expect(warningApplies(off, status)).toBe(false);
      expect(warningApplies({ ...onlyActive, enabled: false }, status)).toBe(false);
    }
  });

  it("uno stato scritto male in database non diventa `active`", () => {
    expect(asSubscriptionStatus("active ")).toBe("none");
    expect(asSubscriptionStatus("active")).toBe("active");
  });
});

describe("budgetStatus: sano, previsto, esaurito", () => {
  // dicembre: 31 giorni. Al giorno 10 sono trascorsi 10 giorni dal primo.
  const base = { today: "2026-12-10", firstSpendDay: "2026-12-01", thresholdDays: 3 };

  it("nessun budget mensile: niente da avvisare, e lo stato lo dice", () => {
    expect(budgetStatus({ ...base, monthlyBudgetUsd: null, spentUsd: 5 })).toMatchObject({
      state: "none",
      remainingUsd: null,
      projectedDaysLeft: null,
    });
  });

  it("zero spesa: sano, e nessuna proiezione inventata", () => {
    expect(budgetStatus({ ...base, firstSpendDay: null, monthlyBudgetUsd: 10, spentUsd: 0 })).toMatchObject({
      state: "healthy",
      remainingUsd: 10,
      projectedDaysLeft: null,
      basedOnDays: 0,
    });
  });

  it("lontano dall'esaurimento: sano, ma la stima c'è", () => {
    // 2 $ in 10 giorni = 0,2 $/giorno; restano 8 $ = 40 giorni
    expect(budgetStatus({ ...base, monthlyBudgetUsd: 10, spentUsd: 2 })).toMatchObject({
      state: "healthy",
      remainingUsd: 8,
      projectedDaysLeft: 40,
      basedOnDays: 10,
    });
  });

  it("esaurimento entro la soglia di default (3 giorni): previsto", () => {
    // 9 $ in 10 giorni = 0,9 $/giorno; resta 1 $ = 1,1 giorni
    const result = budgetStatus({ ...base, monthlyBudgetUsd: 10, spentUsd: 9 });
    expect(result.state).toBe("projected");
    expect(result.projectedDaysLeft).toBe(1.1);
  });

  it("un esaurimento a 4 giorni non avvisa con la soglia 3 e avvisa con la soglia 5", () => {
    // 8 $ in 10 giorni = 0,8; restano 2 $ = 2,5 giorni -> scelgo numeri a 4 giorni:
    // 6 $ in 10 giorni = 0,6; restano 2,4 $ = 4 giorni
    const input = { ...base, monthlyBudgetUsd: 8.4, spentUsd: 6 };
    expect(budgetStatus({ ...input, thresholdDays: 3 })).toMatchObject({ state: "healthy", projectedDaysLeft: 4 });
    expect(budgetStatus({ ...input, thresholdDays: 5 }).state).toBe("projected");
  });

  it("budget finito: esaurito, anche a residuo esattamente zero", () => {
    expect(budgetStatus({ ...base, monthlyBudgetUsd: 10, spentUsd: 10 })).toMatchObject({
      state: "exhausted",
      remainingUsd: 0,
    });
  });

  it("budget sforato: il residuo resta NEGATIVO, non si tronca", () => {
    expect(budgetStatus({ ...base, monthlyBudgetUsd: 10, spentUsd: 12.5 })).toMatchObject({
      state: "exhausted",
      remainingUsd: -2.5,
    });
  });

  it("un budget di zero dollari con nessuna spesa è già esaurito, non sano", () => {
    expect(budgetStatus({ ...base, firstSpendDay: null, monthlyBudgetUsd: 0, spentUsd: 0 }).state).toBe("exhausted");
  });

  it("storia incompleta: la media conta dal primo giorno con spesa, e basedOnDays lo dice", () => {
    // la casa ha cominciato il 9: 2 giorni (9 e 10), 1 $ in 2 giorni = 0,5; restano 4 $ = 8 giorni
    expect(
      budgetStatus({ ...base, firstSpendDay: "2026-12-09", monthlyBudgetUsd: 5, spentUsd: 1 }),
    ).toMatchObject({ state: "healthy", basedOnDays: 2, projectedDaysLeft: 8 });
  });

  it("primo giorno del mese: un giorno di storia, non zero", () => {
    expect(
      budgetStatus({ ...base, today: "2026-12-01", monthlyBudgetUsd: 10, spentUsd: 4 }).basedOnDays,
    ).toBe(1);
  });
});
