import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseNumbers, renderCfo } from "./cfo.js";
import { runCostReportFromFile } from "./costCommands.js";
import { buildNumbers, type BuildOptions, type InstallationInput } from "./costReport.js";
import { parsePricing, PricingError, readPricing } from "./pricing.js";

/**
 * Prezzo, cambio e margine (UGOMKT-7, ADR-134). I numeri sono scelti perché il margine si verifichi a mente:
 * tre gosino-mesi da 0,20 / 0,40 / 0,10 dollari, media 0,233333; con prezzo 10 € e cambio 0,5 il costo medio
 * è 0,1167 € e il margine 9,88 €. NON sono il prezzo né il cambio del progetto: quelli non esistono ancora.
 */

const TODAY = "2026-12-01";
const valid = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    schema: 1,
    monthlyPriceEur: 10,
    vatBasis: "excluded",
    eurPerUsd: 0.5,
    eurPerUsdDate: "2026-11-20",
    ...overrides,
  });

describe("parsePricing — la forma del file e cosa rifiuta", () => {
  it("accetta un file completo e uno tutto null (non deciso)", () => {
    expect(parsePricing(valid(), TODAY)).toMatchObject({ monthlyPriceEur: 10, eurPerUsd: 0.5 });
    const empty = parsePricing(valid({ monthlyPriceEur: null, eurPerUsd: null, eurPerUsdDate: null }), TODAY);
    expect(empty.monthlyPriceEur).toBeNull();
  });

  it.each([
    ["prezzo zero", { monthlyPriceEur: 0 }],
    ["prezzo negativo", { monthlyPriceEur: -5 }],
    ["cambio zero", { eurPerUsd: 0 }],
    ["cambio negativo", { eurPerUsd: -0.9 }],
    ["cambio senza data", { eurPerUsdDate: null }],
    ["data senza cambio", { eurPerUsd: null }],
    ["data che non esiste", { eurPerUsdDate: "2026-02-31" }],
    ["data scritta male", { eurPerUsdDate: "20/11/2026" }],
    ["prezzo lordo (IVA inclusa)", { vatBasis: "included" }],
    ["chiave sconosciuta", { prezzoLordo: 12 }],
    ["versione sconosciuta", { schema: 2 }],
    ["prezzo scritto come stringa", { monthlyPriceEur: "10" }],
  ])("rifiuta: %s", (_name, overrides) => {
    expect(() => parsePricing(valid(overrides), TODAY)).toThrow(PricingError);
  });

  it("rifiuta una data del cambio nel futuro: un tasso non si fissa domani", () => {
    expect(() => parsePricing(valid({ eurPerUsdDate: "2026-12-02" }), TODAY)).toThrow(/futuro/);
  });

  it("non è JSON: lo dice, non un errore criptico", () => {
    expect(() => parsePricing("{", TODAY)).toThrow(/JSON/);
  });
});

const OPTIONS: BuildOptions = {
  models: { chat: "m/chat", voice: "m/voice", embeddings: "m/embed", dictation: "m/stt", vision: "m/vision" },
  today: "2026-11-30",
  months: 6,
  defaultDailyCapUsd: 0.5,
  capAlertDays: 3,
  attestedReal: true,
  now: new Date("2026-12-01T10:00:00Z"),
};
const row = (gosinoId: string, costUsd: number) => ({ gosinoId, month: "2026-11", model: "m/chat", costUsd });
const input = (rows = [row("g1", 0.2), row("g2", 0.4), row("g3", 0.1)]): InstallationInput => ({
  rows,
  days: [],
  caps: [],
  houses: 1,
  connectionIsOwner: true,
});
const cfo = (pricing: Record<string, unknown> | undefined, rows?: InstallationInput["rows"]) =>
  renderCfo(
    buildNumbers(input(rows), { ...OPTIONS, ...(pricing !== undefined && { pricing: parsePricing(valid(pricing), TODAY) }) }),
  );

describe("il margine nel CFO", () => {
  it("con prezzo e cambio: costo medio in euro, margine, IVA esclusa, data del cambio e le esclusioni", () => {
    const markdown = cfo({});
    expect(markdown).toContain("Prezzo 10.00 € al mese, cambio 0.5");
    expect(markdown).toContain("costo medio 0.1167 €");
    expect(markdown).toContain("margine 9.88 €");
    expect(markdown).toContain("IVA esclusa");
    expect(markdown).toContain("fissato il 2026-11-20 (11 giorni prima di questo report)");
    expect(markdown).toContain("non include server, backup, banda, persone né commissioni di pagamento");
    expect(markdown).toContain("sovrastima");
  });

  it("il cambio conta: lo stesso prezzo con un cambio doppio dà un altro margine (mutazione)", () => {
    expect(cfo({ eurPerUsd: 1 })).toContain("costo medio 0.2333 €");
    expect(cfo({ eurPerUsd: 1 })).not.toContain("costo medio 0.1167 €");
  });

  it("margine negativo, e margine positivo sul costo medio ma negativo sul 90° percentile", () => {
    expect(cfo({ monthlyPriceEur: 0.1 })).toContain("**Margine negativo**");
    // 0,30 € di prezzo: sopra il costo medio (0,1167 €) ma sotto il 90° percentile (0,4 $ × 1 = 0,4 €)
    expect(cfo({ monthlyPriceEur: 0.3, eurPerUsd: 1 })).toContain("negativo sul 90° percentile");
  });

  it("campione insufficiente: il margine è un'indicazione, non una base per un prezzo", () => {
    const markdown = cfo({}, [row("g1", 0.2), row("g2", 0.4)]);
    expect(markdown).toContain("Il campione è insufficiente");
  });

  it("senza nessuna configurazione: non calcolato, e lo dice senza una cifra", () => {
    const markdown = cfo(undefined);
    expect(markdown).toContain("**Non calcolato**");
    expect(markdown).toContain("docs/finance/pricing.json");
    expect(markdown).not.toMatch(/margine \d/);
  });

  it("con solo uno dei due: non calcolato, e dice quale manca", () => {
    const withRateOnly = renderCfo(
      buildNumbers(input(), { ...OPTIONS, pricing: parsePricing(valid({ monthlyPriceEur: null }), TODAY) }),
    );
    expect(withRateOnly).toContain("**Non calcolato**: manca il prezzo mensile");
    const priceOnly = renderCfo(
      buildNumbers(input(), { ...OPTIONS, pricing: parsePricing(valid({ eurPerUsd: null, eurPerUsdDate: null }), TODAY) }),
    );
    expect(priceOnly).toContain("**Non calcolato**: manca il cambio");
    expect(priceOnly).not.toMatch(/margine \d/);
  });

  it("un numbers.json di prima (senza data né IVA nel prezzo) si legge ancora", () => {
    const old = JSON.stringify({
      ...buildNumbers(input(), OPTIONS),
      pricing: { monthlyPriceEur: 10, eurPerUsd: 0.5 },
    });
    const markdown = renderCfo(parseNumbers(old));
    expect(markdown).toContain("margine 9.88 €");
    expect(markdown).toContain("non dice quando è stato fissato");
  });
});

describe("`ugo cost-report --prezzi` con file veri su disco", () => {
  let folder: string;
  let stdout: string;
  let stderr: string;
  const previousInit = process.env.INIT_CWD;
  const aggregates = JSON.stringify({
    today: "2026-11-30",
    months: 6,
    rows: [row("g1", 0.2), row("g2", 0.4), row("g3", 0.1)],
    days: [],
    caps: [],
    houses: 1,
    connectionIsOwner: true,
  });

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), "prezzi-"));
    process.env.INIT_CWD = folder;
    stdout = "";
    stderr = "";
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      stdout += String(chunk);
      return true;
    });
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      stderr += args.map(String).join(" ") + "\n";
    });
    await writeFile(join(folder, "aggregati.json"), aggregates);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    if (previousInit === undefined) delete process.env.INIT_CWD;
    else process.env.INIT_CWD = previousInit;
    await rm(folder, { recursive: true, force: true });
  });

  const pricingOf = () => (JSON.parse(stdout) as { pricing: Record<string, unknown> }).pricing;

  it("--prezzi valido, con percorso relativo: prezzo, cambio, data e IVA arrivano in numbers.json", async () => {
    await writeFile(join(folder, "prezzi.json"), valid({ eurPerUsdDate: "2026-11-20" }));
    expect(await runCostReportFromFile("aggregati.json", { reale: true, prezzi: "prezzi.json" })).toBe(0);
    expect(pricingOf()).toEqual({ monthlyPriceEur: 10, eurPerUsd: 0.5, eurPerUsdDate: "2026-11-20", vatBasis: "excluded" });
  });

  it("senza --prezzi e senza docs/finance/pricing.json: nessun prezzo, nessun errore", async () => {
    expect(await runCostReportFromFile("aggregati.json", { reale: true })).toBe(0);
    expect(pricingOf()).toEqual({ monthlyPriceEur: null, eurPerUsd: null });
  });

  it("senza --prezzi usa docs/finance/pricing.json se c'è", async () => {
    await mkdir(join(folder, "docs/finance"), { recursive: true });
    await writeFile(join(folder, "docs/finance/pricing.json"), valid());
    expect(await runCostReportFromFile("aggregati.json", { reale: true })).toBe(0);
    expect(pricingOf().monthlyPriceEur).toBe(10);
  });

  it("un file presente ma invalido ferma il comando (exit 1), e non scrive un numbers.json senza prezzo", async () => {
    await mkdir(join(folder, "docs/finance"), { recursive: true });
    await writeFile(join(folder, "docs/finance/pricing.json"), valid({ monthlyPriceEur: -3 }));
    expect(await runCostReportFromFile("aggregati.json", { reale: true })).toBe(1);
    expect(stdout).toBe("");
    expect(stderr).toContain("docs/finance/pricing.json");
  });

  it("un --prezzi che non esiste è un errore, a differenza del file di default assente", async () => {
    expect(await runCostReportFromFile("aggregati.json", { reale: true, prezzi: "non-c-e.json" })).toBe(1);
    expect(stderr).toContain("non riesco a leggere non-c-e.json");
    await expect(readPricing(undefined, TODAY)).resolves.toBeUndefined();
  });
});
