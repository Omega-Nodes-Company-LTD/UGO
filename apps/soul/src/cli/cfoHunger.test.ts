import { describe, expect, it } from "vitest";
import type { HouseConfig } from "./budgetSection.js";
import { renderCfo } from "./cfo.js";
import { buildCommercialSection, type RateInput } from "./commercialSection.js";
import { buildNumbers, type BuildOptions, type InstallationInput } from "./costReport.js";

/**
 * La sezione «Un domestico tipico, un mese normale, col piano base» (UGOMKT-19, criterio 1) del CFO.
 * Numeri di PROVA (piano 30 €, cambio 0,5, costi inventati per il conto a mente): non sono né il prezzo né
 * un costo misurato del progetto. Il punto è il RIFIUTO: senza campione, prezzo e cambio non si dimostra niente.
 */

const MODELS = { chat: "m/chat", voice: "m/voice", embeddings: "m/embed", dictation: "m/stt", vision: "m/vision" };
const OPTIONS: BuildOptions = {
  models: MODELS,
  today: "2026-12-10",
  months: 6,
  defaultDailyCapUsd: 0.5,
  capAlertDays: 3,
  attestedReal: true,
  now: new Date("2026-12-11T10:00:00Z"),
};
const RATE: RateInput = { eurPerUsd: 0.5, rateDate: "2026-11-01", source: "manual" };
const house = (accountId: string, planPriceEur: number | null): HouseConfig => ({
  accountId,
  subscriptionStatus: "active",
  monthlyBudgetUsd: null,
  warningEnabled: null,
  warningScope: null,
  warningDays: null,
  planPriceEur,
});

/** `n` gosino-mesi tutti da `costUsd` dollari */
const rows = (n: number, costUsd: number) =>
  Array.from({ length: n }, (_, index) => ({ gosinoId: `g${String(index)}`, month: "2026-11", model: MODELS.chat, costUsd }));

const input = (over: Partial<InstallationInput> = {}): InstallationInput => ({
  rows: rows(4, 10),
  days: [{ accountId: "a1", date: "2026-11-15", costUsd: 10 }],
  caps: [{ accountId: "a1", dailyBudgetUsd: null }],
  houses: 1,
  connectionIsOwner: true,
  houseConfigs: [house("a1", 30)],
  rates: [RATE],
  receipts: [],
  ...over,
});

describe("la sezione sul domestico tipico nel CFO", () => {
  it("con campione, piano base e cambio dice quanto del piano consuma e che ci sta", () => {
    const markdown = renderCfo(buildNumbers(input(), OPTIONS));
    expect(markdown).toContain("## Un domestico tipico, un mese normale, col piano base");
    // p90 = 10 $ → 5 € su 30 €
    expect(markdown).toContain("**5.00 €**");
    expect(markdown).toContain("**30.00 €**");
    expect(markdown).toContain("16.7% del prezzo");
    expect(markdown).toContain("**sta dentro** il prezzo");
    expect(markdown).not.toContain("Non dimostrato");
  });

  it("se il costo supera il piano base lo dice, invece di tacere", () => {
    const markdown = renderCfo(buildNumbers(input({ rows: rows(4, 100) }), OPTIONS));
    expect(markdown).toContain("**supera** il prezzo");
  });

  it("senza campione sufficiente NON dimostra, e dice quanti gosino-mesi mancano", () => {
    const markdown = renderCfo(buildNumbers(input({ rows: rows(2, 10) }), OPTIONS));
    expect(markdown).toContain("**Non dimostrato**");
    expect(markdown).toContain("2 gosino-mesi misurati, il minimo è 3");
    expect(markdown).not.toContain("sta dentro");
  });

  it("senza piano né cambio NON dimostra e li elenca; senza blocco commerciale (file vecchio) nemmeno", () => {
    const noPlan = renderCfo(buildNumbers(input({ houseConfigs: [house("a1", null)], rates: [] }), OPTIONS));
    expect(noPlan).toContain("nessun piano base con un prezzo");
    expect(noPlan).toContain("nessun tasso di cambio impostato");
    const legacy = renderCfo(buildNumbers(input({ houseConfigs: undefined }), OPTIONS));
    expect(legacy).toContain("**Non dimostrato**");
  });
});

describe("il piano base nel file dei numeri", () => {
  it("è il prezzo più basso fra i piani assegnati, e null se nessuna casa ne ha uno", () => {
    const withPlans = buildCommercialSection([house("a1", 30), house("a2", 12), house("a3", null)], [], "2026-12-10", 6, [RATE], []);
    expect(withPlans.basePlanPriceEur).toBe(12);
    const none = buildCommercialSection([house("a1", null)], [], "2026-12-10", 6, [RATE], []);
    expect(none.basePlanPriceEur).toBeNull();
  });
});
