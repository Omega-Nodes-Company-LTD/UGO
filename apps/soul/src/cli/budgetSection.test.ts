import { describe, expect, it } from "vitest";
import { parseAggregates, toInstallation } from "./aggregates.js";
import { buildBudgetSection, type HouseConfig } from "./budgetSection.js";
import { renderCfo } from "./cfo.js";
import { buildNumbers, numbersSchema, type BuildOptions, type InstallationInput } from "./costReport.js";

const MODELS = { chat: "m/chat", voice: "m/voice", embeddings: "m/embed", dictation: "m/stt", vision: "m/vision" };
const OPTIONS: BuildOptions = {
  models: MODELS,
  today: "2026-11-10",
  months: 6,
  defaultDailyCapUsd: 0.5,
  capAlertDays: 3,
  attestedReal: true,
  now: new Date("2026-11-10T10:00:00Z"),
};

const house = (accountId: string, overrides: Partial<HouseConfig> = {}): HouseConfig => ({
  accountId,
  subscriptionStatus: "none",
  monthlyBudgetUsd: null,
  warningEnabled: null,
  warningScope: null,
  warningDays: null,
  ...overrides,
});

// dal primo del mese: 10 giorni trascorsi
const spend = (accountId: string, costUsd: number) => ({ accountId, date: "2026-11-01", costUsd });

describe("buildBudgetSection — conteggi, mai ricavi", () => {
  it("una installazione senza configurazione: tutto `none`, nessun budget, avvisi di default", () => {
    const section = buildBudgetSection([house("a1"), house("a2")], [], "2026-11-10", 3);
    expect(section.subscriptions).toEqual({ none: 2, trial: 0, active: 0, suspended: 0, cancelled: 0 });
    expect(section.budgets).toEqual({ housesWithMonthlyBudget: 0, housesExhausted: 0, housesProjected: 0, housesAlerting: 0 });
    expect(section.warning).toEqual({ defaultDays: 3, housesDisabled: 0, housesRestrictedToActive: 0 });
  });

  it("conta ogni stato, e uno stato sconosciuto non diventa `active`", () => {
    const configs = ["none", "trial", "active", "active", "suspended", "cancelled", "boh"].map((status, index) =>
      house(`a${String(index)}`, { subscriptionStatus: status }),
    );
    expect(buildBudgetSection(configs, [], "2026-11-10", 3).subscriptions).toEqual({
      none: 2, // «none» e lo sconosciuto
      trial: 1,
      active: 2,
      suspended: 1,
      cancelled: 1,
    });
  });

  it("esaurite e previste: sano non conta, e «avvisa» vale solo dove l'ambito lo consente", () => {
    const configs = [
      house("a1", { monthlyBudgetUsd: 100 }), // 9 $ in 10 giorni: sano
      house("a2", { monthlyBudgetUsd: 10 }), // resta 1 $ a 0,9 $/giorno: previsto
      house("a3", { monthlyBudgetUsd: 5 }), // sforato: esaurito
      house("a4", { monthlyBudgetUsd: 10, warningScope: "active_subscriptions" }), // previsto, ma fuori ambito
      house("a5", { monthlyBudgetUsd: 10, warningEnabled: false }), // previsto, ma spento
    ];
    const days = ["a1", "a2", "a3", "a4", "a5"].map((id) => spend(id, 9));
    expect(buildBudgetSection(configs, days, "2026-11-10", 3).budgets).toEqual({
      housesWithMonthlyBudget: 5,
      housesExhausted: 1,
      housesProjected: 3,
      housesAlerting: 2, // a2 e a3
    });
  });

  it("cambia ambito e spegnimento nel conteggio delle impostazioni", () => {
    const configs = [house("a1", { warningEnabled: false }), house("a2", { warningScope: "active_subscriptions" }), house("a3")];
    expect(buildBudgetSection(configs, [], "2026-11-10", 5).warning).toEqual({
      defaultDays: 5,
      housesDisabled: 1,
      housesRestrictedToActive: 1,
    });
  });
});

const base: InstallationInput = {
  rows: [{ gosinoId: "g1", month: "2026-11", model: MODELS.chat, costUsd: 1 }],
  days: [spend("a1", 1)],
  caps: [{ accountId: "a1", dailyBudgetUsd: null }],
  houses: 1,
  connectionIsOwner: true,
};

describe("numbers.json e CFO con e senza i campi nuovi", () => {
  it("senza configurazioni il file non porta i campi nuovi, e resta valido (formato di prima)", () => {
    const numbers = buildNumbers(base, OPTIONS);
    expect(numbers).not.toHaveProperty("subscriptions");
    expect(numbersSchema.safeParse(JSON.parse(JSON.stringify(numbers))).success).toBe(true);
    expect(renderCfo(numbers)).not.toContain("Budget mensili, abbonamenti e avvisi");
  });

  it("con le configurazioni: il CFO distingue costi reali, budget, abbonamenti e stima, senza un margine", () => {
    const numbers = buildNumbers(
      { ...base, houseConfigs: [house("a1", { subscriptionStatus: "active", monthlyBudgetUsd: 10 })] },
      OPTIONS,
    );
    const markdown = renderCfo(numbers);
    expect(markdown).toContain("## Budget mensili, abbonamenti e avvisi");
    expect(markdown).toContain("non la prova di un pagamento");
    expect(markdown).toContain("active 1");
    expect(markdown).toContain("una **stima**, non una garanzia");
    expect(markdown).toContain("in attesa di configurazione commerciale");
    // nessuna cifra di margine, ricavo o redditività
    expect(markdown).not.toMatch(/(margine|ricavi?|redditività) \d/i);
    expect(numbers.pricing).toEqual({ monthlyPriceEur: null, eurPerUsd: null });
  });

  it("un file di aggregati scritto prima dell'aggiunta (senza houseConfigs) si legge ancora", () => {
    const old = JSON.stringify({
      today: "2026-11-10",
      months: 6,
      rows: [],
      days: [],
      caps: [],
      houses: 0,
      connectionIsOwner: true,
    });
    expect(toInstallation(parseAggregates(old)).houseConfigs).toBeUndefined();
  });
});
