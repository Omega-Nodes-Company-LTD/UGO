import { describe, expect, it } from "vitest";
import { parseAggregates, toInstallation } from "./aggregates.js";
import type { HouseConfig } from "./budgetSection.js";
import { renderCfo } from "./cfo.js";
import { buildCommercialSection, type RateInput, type ReceiptRow } from "./commercialSection.js";
import { buildNumbers, numbersSchema, type BuildOptions, type InstallationInput } from "./costReport.js";

/**
 * Ricavo atteso, incassato e redditività nel file dei numeri e nel CFO (UGOMKT-7, ADR-135/136). I numeri sono di
 * PROVA (piano 30 €, cambio 0,5): il conto si fa a mente e NON sono il prezzo né il cambio del progetto.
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

const house = (accountId: string, overrides: Partial<HouseConfig> = {}): HouseConfig => ({
  accountId,
  subscriptionStatus: "active",
  monthlyBudgetUsd: null,
  warningEnabled: null,
  warningScope: null,
  warningDays: null,
  planPriceEur: 30,
  ...overrides,
});
// novembre = l'ultimo mese completo rispetto al 10 dicembre
const spend = (accountId: string, costUsd: number, date = "2026-11-15") => ({ accountId, date, costUsd });
const receipt = (
  accountId: string,
  amountEur: number,
  kind: ReceiptRow["kind"] = "receipt",
  periodMonth = "2026-11",
): ReceiptRow => ({ accountId, periodMonth, kind, amountEur });

describe("buildCommercialSection", () => {
  const configs = [house("a1"), house("a2"), house("a3", { subscriptionStatus: "trial" })];
  // a1 spende 10 $ (5 €), a2 spende 4 $ (2 €), a3 in prova spende 8 $ (4 €); dicembre non conta
  const days = [spend("a1", 10), spend("a2", 4), spend("a3", 8), spend("a1", 99, "2026-12-05")];

  it("ricavo atteso solo dalle case `active`, costo dell'ultimo mese completo, redditività; senza ricevute niente incassato", () => {
    const section = buildCommercialSection(configs, days, "2026-12-10", 6, [RATE], []);
    expect(section).toMatchObject({
      computed: true,
      month: "2026-11",
      houses: 3,
      housesWithPlan: 3,
      housesActive: 2,
      expectedRevenueEur: 60,
      collectedEur: 0,
      costEur: 11,
      marginEur: 49,
      collectedMarginEur: -11,
      housesInLoss: 1, // la prova costa e non incassa
      housesActiveUnpaid: 2,
    });
    expect(section.perHouse).toEqual({ min: 25, median: 26.5, max: 28 });
  });

  it("incassato = ricevute − storni registrati, per casa e per quel mese; gli altri mesi non contano", () => {
    const receipts = [
      receipt("a1", 30),
      receipt("a1", 30, "reversal"), // uno storno annulla la ricevuta
      receipt("a1", 30),
      receipt("a2", 12),
      receipt("a1", 30, "receipt", "2026-10"), // un altro mese: fuori
    ];
    const section = buildCommercialSection(configs, days, "2026-12-10", 6, [RATE], receipts);
    expect(section).toMatchObject({ collectedEur: 42, collectedMarginEur: 31, housesActiveUnpaid: 0 });
  });

  it("il cambio è quello in vigore OGNI giorno: con due tassi la spesa si converte giorno per giorno", () => {
    const rates: RateInput[] = [
      { eurPerUsd: 0.5, rateDate: "2026-11-01", source: "manual" },
      { eurPerUsd: 1, rateDate: "2026-11-10", source: "ecb" },
    ];
    // a1 spende 10 $ il 5 novembre (× 0,5 = 5 €) e 10 $ il 20 novembre (× 1 = 10 €): 15 €, non 20 né 10
    const section = buildCommercialSection(
      [house("a1")],
      [spend("a1", 10, "2026-11-05"), spend("a1", 10, "2026-11-20")],
      "2026-12-10",
      6,
      rates,
      [],
    );
    expect(section.costEur).toBe(15);
    expect(section.rate).toEqual(rates[1]); // l'ultimo salvato
    expect(section.conversion).toEqual({ maxStaleDays: 10, daysBeforeFirstRate: 0 });
  });

  it("non calcola, e dice perché: finestra di un mese, nessun cambio, nessun piano", () => {
    const base = [house("a1")];
    expect(buildCommercialSection(base, [], "2026-12-10", 1, [RATE], []).reasons.join(" ")).toContain("un solo mese");
    expect(buildCommercialSection(base, [], "2026-12-10", 6, [], []).reasons.join(" ")).toContain("nessun tasso di cambio");
    expect(buildCommercialSection([house("a1", { planPriceEur: null })], [], "2026-12-10", 6, [RATE], []).reasons.join(" ")).toContain(
      "nessuna casa ha un piano",
    );
    expect(buildCommercialSection(base, [], "2026-12-10", 6, [], [])).toMatchObject({ computed: false, month: null, expectedRevenueEur: 0 });
  });

  it("nessun id e nessun riferimento di documento nell'uscita: solo conteggi, somme e distribuzione", () => {
    const text = JSON.stringify(
      buildCommercialSection([house("a-segreta-1")], [spend("a-segreta-1", 10)], "2026-12-10", 6, [RATE], [receipt("a-segreta-1", 30)]),
    );
    expect(text).not.toContain("a-segreta-1");
  });
});

const input = (overrides: Partial<InstallationInput> = {}): InstallationInput => ({
  rows: [{ gosinoId: "g1", month: "2026-11", model: MODELS.chat, costUsd: 10 }],
  days: [spend("a1", 10)],
  caps: [{ accountId: "a1", dailyBudgetUsd: null }],
  houses: 1,
  connectionIsOwner: true,
  houseConfigs: [house("a1")],
  rates: [RATE],
  receipts: [receipt("a1", 30)],
  ...overrides,
});

describe("il CFO con ricavo atteso, incassato e redditività", () => {
  it("dice che il ricavo è ATTESO, l'incassato REGISTRATO e non verificato, il costo solo variabile, e il cambio giorno per giorno", () => {
    const markdown = renderCfo(buildNumbers(input(), OPTIONS));
    expect(markdown).toContain("## Ricavo atteso, incassato e redditività");
    expect(markdown).toContain("| 30.00 | 30.00 | 5.00 | 25.00 | 25.00 | 0 |");
    expect(markdown).toContain("non è verificato da una banca o da un fornitore");
    expect(markdown).toContain("giorno per giorno");
    expect(markdown).toContain("non include server, backup, banda, persone né commissioni di pagamento");
    expect(markdown).toContain("sovrastimata");
    expect(markdown).toContain("riferito al 2026-11-01 (40 giorni prima di questo report, fonte: inserito a mano)");
    expect(markdown).toContain("non quello che una banca ha applicato");
    expect(markdown).toContain("non la prova di un pagamento");
  });

  it("segnala le case attive senza nessun incasso registrato", () => {
    expect(renderCfo(buildNumbers(input({ receipts: [] }), OPTIONS))).toContain("**niente registrato** per il mese: 1");
  });

  it("la BCE è nominata come tasso di riferimento", () => {
    expect(renderCfo(buildNumbers(input({ rates: [{ ...RATE, source: "ecb" }] }), OPTIONS))).toContain("BCE, tasso di riferimento");
  });

  it("senza cambio non c'è nessuna cifra: «Non calcolato, in attesa di configurazione commerciale» e il motivo", () => {
    const markdown = renderCfo(buildNumbers(input({ rates: [] }), OPTIONS));
    expect(markdown).toContain("**Non calcolato**, in attesa di configurazione commerciale: nessun tasso di cambio impostato");
    expect(markdown).not.toContain("| 30.00 |");
  });

  it("il vecchio margine «per gosino» non si scrive più: il prezzo è per casa", () => {
    const numbers = buildNumbers(input(), OPTIONS);
    expect(numbers.pricing).toEqual({ monthlyPriceEur: null, eurPerUsd: null });
    expect(renderCfo(numbers)).toContain("il prezzo è **per casa**");
  });

  it("un numbers.json di prima (senza `commercial`) si legge ancora, e un file di aggregati vecchio pure", () => {
    const old = buildNumbers({ ...input(), houseConfigs: undefined, rates: undefined, receipts: undefined }, OPTIONS);
    expect(old).not.toHaveProperty("commercial");
    expect(numbersSchema.safeParse(JSON.parse(JSON.stringify(old))).success).toBe(true);
    expect(renderCfo(old)).not.toContain("Ricavo atteso");
    const aggregates = JSON.stringify({ today: "2026-12-10", months: 6, rows: [], days: [], caps: [], houses: 0, connectionIsOwner: true });
    expect(toInstallation(parseAggregates(aggregates)).rates).toBeUndefined();
    expect(toInstallation(parseAggregates(aggregates)).receipts).toBeUndefined();
  });

  it("gli aggregati portano il prezzo del piano, la storia dei tassi e le ricevute anonime (e solo quelli)", () => {
    const aggregates = parseAggregates(
      JSON.stringify({
        today: "2026-12-10",
        months: 6,
        rows: [],
        days: [],
        caps: [],
        houses: 1,
        connectionIsOwner: true,
        houseConfigs: [{ ...house("a1"), planPriceEur: 30 }],
        rates: [RATE],
        receipts: [receipt("a1", 30)],
      }),
    );
    const installation = toInstallation(aggregates);
    expect(installation.rates).toEqual([RATE]);
    expect(installation.receipts).toEqual([receipt("a1", 30)]);
    expect(installation.houseConfigs?.[0]?.planPriceEur).toBe(30);
  });
});
