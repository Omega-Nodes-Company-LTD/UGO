import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runCfo, runCostReportFromFile } from "./costCommands.js";
import { buildNumbers } from "./costReport.js";

/**
 * `ugo cfo` con file veri su disco (UGOMKT-7). Il comando non ha bisogno di database né di rete: legge
 * un file e scrive su stdout, e `INIT_CWD` è la cartella da cui pnpm è stato lanciato, quella in cui
 * chi scrive `--numeri docs/finance/numbers.json` pensa di essere.
 */

const MODELS = { chat: "m/chat", voice: "m/voice", embeddings: "m/embed", dictation: "m/stt", vision: "m/vision" };

function numbers(attestedReal: boolean): string {
  return JSON.stringify(
    buildNumbers(
      {
        rows: [
          { gosinoId: "g1", month: "2026-11", model: MODELS.chat, costUsd: 0.2 },
          { gosinoId: "g2", month: "2026-11", model: MODELS.chat, costUsd: 0.4 },
          { gosinoId: "g3", month: "2026-11", model: MODELS.voice, costUsd: 0.1 },
        ],
        days: [],
        caps: [],
        houses: 1,
        connectionIsOwner: true,
      },
      {
        models: MODELS,
        today: "2026-11-30",
        months: 6,
        defaultDailyCapUsd: 0.5,
        capAlertDays: 3,
        attestedReal,
        now: new Date("2026-12-01T10:00:00Z"),
      },
    ),
  );
}

describe("runCfo", () => {
  let folder: string;
  let stdout: string;
  let stderr: string;
  const previousInit = process.env.INIT_CWD;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), "cfo-"));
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
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    if (previousInit === undefined) delete process.env.INIT_CWD;
    else process.env.INIT_CWD = previousInit;
    await rm(folder, { recursive: true, force: true });
  });

  it("legge un percorso relativo dalla cartella da cui è stato lanciato pnpm, e scrive il riepilogo", async () => {
    await writeFile(join(folder, "numbers.json"), numbers(true));
    expect(await runCfo("numbers.json")).toBe(0);
    expect(stdout).toContain("# CFO — costo variabile reale per gosino");
    // tre gosino-mesi: 0,20 / 0,40 / 0,10 → mediana 0,20
    expect(stdout).toContain("$0.2000");
  });

  it("si rifiuta di leggere numeri non misurati, dice perché ed esce con 1", async () => {
    await writeFile(join(folder, "numbers.json"), numbers(false));
    expect(await runCfo("numbers.json")).toBe(1);
    expect(stdout).toBe("");
    expect(stderr).toContain("--reale");
  });

  describe("cost-report --aggregati: dagli aggregati della query, senza database", () => {
    const aggregates = (overrides: Record<string, unknown> = {}) =>
      JSON.stringify({
        today: "2026-11-30",
        months: 6,
        rows: [
          { gosinoId: "g1", month: "2026-11", model: "deepseek/deepseek-v4-flash", costUsd: 0.2 },
          { gosinoId: "g2", month: "2026-11", model: "deepseek/deepseek-v4-flash", costUsd: 0.4 },
          { gosinoId: "g3", month: "2026-11", model: "elevenlabs/eleven-v4", costUsd: 0.1 },
        ],
        days: [{ accountId: "a1", date: "2026-11-02", costUsd: 0.7 }],
        caps: [{ accountId: "a1", dailyBudgetUsd: null }],
        houses: 1,
        connectionIsOwner: true,
        ...overrides,
      });

    it("con --reale e la connessione dell'owner scrive un numbers.json misurato, senza nessun id", async () => {
      await writeFile(join(folder, "aggregati.json"), aggregates());
      expect(await runCostReportFromFile("aggregati.json", { reale: true })).toBe(0);
      const numbers = JSON.parse(stdout) as { measured: boolean; gosinoMonths: number; perGosinoMonth: { medianUsd: number } };
      expect(numbers.measured).toBe(true);
      expect(numbers.gosinoMonths).toBe(3);
      expect(numbers.perGosinoMonth.medianUsd).toBe(0.2);
      expect(stdout).not.toMatch(/"g[0-9]"|"a[0-9]"/);
    });

    it("senza --reale, o se la query non girava come owner, il file dice «non misurato» e dice perché", async () => {
      await writeFile(join(folder, "aggregati.json"), aggregates());
      await runCostReportFromFile("aggregati.json", { reale: false });
      expect(JSON.parse(stdout)).toMatchObject({ measured: false });
      expect(stderr).toContain("--reale");

      stdout = "";
      stderr = "";
      await writeFile(join(folder, "non-owner.json"), aggregates({ connectionIsOwner: false }));
      await runCostReportFromFile("non-owner.json", { reale: true });
      expect(JSON.parse(stdout)).toMatchObject({ measured: false });
      expect(stderr).toContain("owner");
    });

    it("avvisa se --mesi contraddice i mesi della query, e tace quando coincidono", async () => {
      await writeFile(join(folder, "aggregati.json"), aggregates());
      // la query copre 6 mesi: chiedere 12 non può cambiarli, e va detto
      expect(await runCostReportFromFile("aggregati.json", { reale: true, mesi: "12" })).toBe(0);
      expect(stderr).toContain("--mesi 12 ignorato");
      expect(stderr).toContain("6 mesi");
      expect(JSON.parse(stdout)).toMatchObject({ window: { months: 6 } });

      stderr = "";
      stdout = "";
      await runCostReportFromFile("aggregati.json", { reale: true, mesi: "6" });
      await runCostReportFromFile("aggregati.json", { reale: true });
      expect(stderr).not.toContain("ignorato");
    });

    it("un file che non c'è o che non è l'uscita della query esce con 1 senza scrivere un file di numeri", async () => {
      expect(await runCostReportFromFile("manca.json", { reale: true })).toBe(1);
      await writeFile(join(folder, "rotto.json"), JSON.stringify({ rows: "no" }));
      expect(await runCostReportFromFile("rotto.json", { reale: true })).toBe(1);
      await writeFile(join(folder, "costo-negativo.json"), aggregates({ rows: [{ gosinoId: "g1", month: "2026-11", model: "m", costUsd: -1 }] }));
      expect(await runCostReportFromFile("costo-negativo.json", { reale: true })).toBe(1);
      expect(stdout).toBe("");
    });
  });

  it("senza --numeri, con un file che non c'è o con una forma sbagliata esce con 1 senza stampare un riepilogo", async () => {
    expect(await runCfo(undefined)).toBe(1);
    expect(await runCfo("manca.json")).toBe(1);
    await writeFile(join(folder, "rotto.json"), JSON.stringify({ schema: 99 }));
    expect(await runCfo("rotto.json")).toBe(1);
    await writeFile(join(folder, "non-json.json"), "non è json");
    expect(await runCfo("non-json.json")).toBe(1);
    expect(stdout).toBe("");
  });
});
