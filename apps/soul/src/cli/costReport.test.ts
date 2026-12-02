import { describe, expect, it } from "vitest";
import { CfoRefusal, parseNumbers, renderCfo } from "./cfo.js";
import {
  buildNumbers,
  numbersSchema,
  type BuildOptions,
  type InstallationInput,
} from "./costReport.js";

const MODELS = {
  chat: "m/chat",
  voice: "m/voice",
  embeddings: "m/embed",
  dictation: "m/stt",
  vision: "m/vision",
};

const OPTIONS: BuildOptions = {
  models: MODELS,
  today: "2026-11-30",
  months: 6,
  defaultDailyCapUsd: 0.5,
  capAlertDays: 2,
  attestedReal: true,
  now: new Date("2026-12-01T10:00:00Z"),
};

const row = (gosinoId: string, month: string, model: string, costUsd: number) => ({ gosinoId, month, model, costUsd });

/** Tre gosino-mesi in due case: 0,30 / 0,10 / 1,00 (una creatura spende molto più delle altre). */
function installation(overrides: Partial<InstallationInput> = {}): InstallationInput {
  return {
    rows: [
      row("g-secret-1", "2026-11", MODELS.chat, 0.2),
      row("g-secret-1", "2026-11", MODELS.voice, 0.1),
      row("g-secret-2", "2026-11", MODELS.chat, 0.1),
      row("g-secret-3", "2026-11", MODELS.chat, 1.0),
    ],
    days: [
      { accountId: "a-secret-1", date: "2026-11-02", costUsd: 0.5 },
      { accountId: "a-secret-1", date: "2026-11-03", costUsd: 0.5 },
      { accountId: "a-secret-2", date: "2026-11-02", costUsd: 0.5 },
    ],
    caps: [
      { accountId: "a-secret-1", dailyBudgetUsd: null },
      { accountId: "a-secret-2", dailyBudgetUsd: 0.4 },
    ],
    houses: 2,
    connectionIsOwner: true,
    ...overrides,
  };
}

describe("buildNumbers — il file che sostituisce le stime", () => {
  it("media e mediana sui gosino-mesi: quello che spende molto trascina la media, non la mediana", () => {
    const numbers = buildNumbers(installation(), OPTIONS);
    expect(numbers.gosinoMonths).toBe(3);
    expect(numbers.perGosinoMonth).toEqual({ meanUsd: 0.466667, medianUsd: 0.3, p90Usd: 1, maxUsd: 1 });
    expect(numbers.sufficient).toBe(true);
    expect(numbers.measured).toBe(true);
  });

  it("le quote per categoria sommano uno, e la voce c'è anche se piccola", () => {
    const numbers = buildNumbers(installation(), OPTIONS);
    expect(Object.values(numbers.categoryShare).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
    expect(numbers.categoryShare.voice).toBeCloseTo(0.1 / 1.4, 5);
  });

  it("nel file non ci sono id, né di case né di creature", () => {
    const text = JSON.stringify(buildNumbers(installation(), OPTIONS));
    expect(text).not.toContain("secret");
  });

  it("non è «misurato» senza l'attestazione che il database sia vero", () => {
    const numbers = buildNumbers(installation(), { ...OPTIONS, attestedReal: false });
    expect(numbers.measured).toBe(false);
    expect(numbers.unmeasuredReasons.join(" ")).toContain("--reale");
  });

  it("non è «misurato» se la connessione non è quella dell'owner: potrebbe non vedere altre case", () => {
    const numbers = buildNumbers(installation({ connectionIsOwner: false }), OPTIONS);
    expect(numbers.measured).toBe(false);
    expect(numbers.unmeasuredReasons.join(" ")).toContain("owner");
  });

  it("senza nessuna riga non c'è niente da misurare, e il campione è insufficiente", () => {
    const numbers = buildNumbers(installation({ rows: [], days: [] }), OPTIONS);
    expect(numbers.measured).toBe(false);
    expect(numbers.sufficient).toBe(false);
    expect(numbers.perGosinoMonth.meanUsd).toBe(0);
  });

  it("sotto il minimo di gosino-mesi il campione è insufficiente anche se misurato", () => {
    const numbers = buildNumbers(installation({ rows: [row("g1", "2026-11", MODELS.chat, 0.3)] }), OPTIONS);
    expect(numbers.measured).toBe(true);
    expect(numbers.sufficient).toBe(false);
  });

  it("conta le case che toccano il tetto per più giorni della soglia, col tetto di ognuna", () => {
    // a-1: tetto di processo 0,50, due giorni a 0,50 → due giorni a tetto = soglia → conta
    // a-2: tetto proprio 0,40, un giorno a 0,50 → uno solo, sotto la soglia
    const numbers = buildNumbers(installation(), OPTIONS);
    expect(numbers.dailyCap).toMatchObject({ defaultUsd: 0.5, housesWithOwnCap: 1, housesOverAlertThreshold: 1 });
  });

  it("il file che esce si rilegge con lo schema, e un file che non lo rispetta si rifiuta", () => {
    const numbers = buildNumbers(installation(), OPTIONS);
    expect(() => numbersSchema.parse(JSON.parse(JSON.stringify(numbers)))).not.toThrow();
    expect(() => parseNumbers(JSON.stringify({ ...numbers, schema: 2 }))).toThrow();
  });
});

describe("renderCfo — il riepilogo, con i suoi limiti", () => {
  const measured = () => buildNumbers(installation(), OPTIONS);

  it("si rifiuta di presentare numeri non misurati, e dice perché", () => {
    const unmeasured = buildNumbers(installation(), { ...OPTIONS, attestedReal: false });
    expect(() => renderCfo(unmeasured)).toThrow(CfoRefusal);
    try {
      renderCfo(unmeasured);
    } catch (error) {
      expect((error as CfoRefusal).reasons.join(" ")).toContain("--reale");
    }
  });

  it("riporta media e mediana, la quota di spesa e quanto del tetto usa una casa", () => {
    const md = renderCfo(measured());
    expect(md).toContain("$0.4667");
    expect(md).toContain("$0.3000");
    expect(md).toContain("chat (e sogno)");
    // tetto 0,50 × 30 = 15: una casa media ne usa lo 3,1%
    expect(md).toContain("3.1%");
  });

  it("senza prezzo NON calcola un margine, e lo dice", () => {
    const md = renderCfo(measured());
    expect(md).toContain("**Non calcolato**");
    expect(md).not.toMatch(/margine \d/);
  });

  it("con prezzo e cambio calcola il margine sul costo medio e sul 90° percentile", () => {
    const numbers = { ...measured(), pricing: { monthlyPriceEur: 10, eurPerUsd: 0.5 } };
    const md = renderCfo(numbers);
    // costo medio 0,466667 $ × 0,5 = 0,2333 €; margine 9,77 €
    expect(md).toContain("margine 9.77");
  });

  it("con un campione insufficiente lo scrive in cima, prima delle cifre", () => {
    const small = buildNumbers(installation({ rows: [row("g1", "2026-11", MODELS.chat, 0.3)] }), OPTIONS);
    const md = renderCfo(small);
    expect(md.indexOf("Campione insufficiente")).toBeGreaterThan(-1);
    expect(md.indexOf("Campione insufficiente")).toBeLessThan(md.indexOf("## Per gosino, al mese"));
  });

  it("la proiezione è lineare e dichiarata tale", () => {
    const md = renderCfo(measured());
    expect(md).toContain("Proiezione (lineare, non una previsione)");
    expect(md).toContain("| 100 | $46.6667 |");
  });
});
