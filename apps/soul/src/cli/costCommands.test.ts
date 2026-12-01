import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runCfo } from "./costCommands.js";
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
