import { readFileSync } from "node:fs";
import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { createDbClient, runMigrations, type DbClient } from "@ugo/db";
import { openRouterKey, startPostgres } from "@ugo/factories";
import {
  APPROVED_CHAT_MODEL,
  characterVerdict,
  LlmClient,
  OpenRouterEmbeddingsClient,
  parseThresholdsFile,
} from "@ugo/memory";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { collect, measureAll, summary, type Collected } from "./runner.js";
import { GOSINI, SITUATIONS } from "./scenarios.js";

/**
 * La regressione del carattere al cambio di modello (UGOMKT-9, ADR-141), sul MODELLO VERO (regola 1: niente stub).
 *
 *   UGO_CHARACTER_MODE=compare    (default) il modello approvato e il candidato, nello stesso giro; blocca se il carattere
 *                                 deriva oltre le soglie calibrate
 *   UGO_CHARACTER_MODE=calibrate  il modello approvato contro sé stesso, tre volte: stampa il rumore, non dà verdetti
 *   UGO_CHARACTER_APPROVED        il modello «prima» (default: l'approvato nel codice). In una PR è quello del ramo BASE:
 *                                 se la PR cambia anche la costante, confrontare il nuovo con sé stesso passerebbe sempre
 *   UGO_CHARACTER_CANDIDATE       il modello «dopo» (default: l'approvato nel codice)
 *   UGO_CHARACTER_THRESHOLDS      il file delle soglie (default: quello del ramo). In una PR è la copia del ramo BASE
 *   UGO_CHARACTER_SAMPLES         campioni per situazione, 2..6 (default 3): il tetto è duro, un input fuori scala fa
 *                                 fallire il test, non spendere
 *
 * Regola 6: il testo delle risposte non si stampa mai. Si stampano numeri.
 */

const MODE = process.env.UGO_CHARACTER_MODE ?? "compare";
const APPROVED = process.env.UGO_CHARACTER_APPROVED ?? APPROVED_CHAT_MODEL;
const CANDIDATE = process.env.UGO_CHARACTER_CANDIDATE ?? APPROVED_CHAT_MODEL;
const SAMPLES = Number(process.env.UGO_CHARACTER_SAMPLES ?? "3");
const BUDGET_USD = 2;

/** In una PR il file delle soglie è quello del ramo BASE (il workflow lo copia): una PR non allarga la propria soglia. */
const THRESHOLDS_PATH = process.env.UGO_CHARACTER_THRESHOLDS ?? new URL("./thresholds.json", import.meta.url);

let container: StartedPostgreSqlContainer;
let db: DbClient;

const llmFor = (model: string): LlmClient =>
  new LlmClient({ db, apiKey: openRouterKey(), model, dailyBudgetUsd: BUDGET_USD });

beforeAll(async () => {
  if (!Number.isInteger(SAMPLES) || SAMPLES < 2 || SAMPLES > 6) {
    throw new Error("UGO_CHARACTER_SAMPLES deve essere un intero fra 2 e 6 (servono almeno 2 campioni per misurare il rumore)");
  }
  if (MODE !== "compare" && MODE !== "calibrate") throw new Error("UGO_CHARACTER_MODE: 'compare' o 'calibrate'");
  const started = await startPostgres();
  container = started.container;
  await runMigrations(started.url);
  db = createDbClient(started.url);
}, 300_000);

afterAll(async () => {
  await db.$client.end();
  await container.stop();
});

const embedder = (): OpenRouterEmbeddingsClient => new OpenRouterEmbeddingsClient({ db, apiKey: openRouterKey() });

describe("il carattere al cambio di modello", () => {
  it.runIf(MODE === "calibrate")(
    "calibrazione: il modello approvato contro sé stesso (3 raccolte), per misurare il rumore",
    async () => {
      const runs: Collected[] = [];
      for (let i = 0; i < 3; i += 1) runs.push(await collect(llmFor(APPROVED), embedder(), SAMPLES));
      const [a, b, c] = runs;
      if (a === undefined || b === undefined || c === undefined) throw new Error("raccolte mancanti");
      const lines = [
        `CALIBRAZIONE ${APPROVED} — ${String(GOSINI.length)} gosini × ${String(SITUATIONS.length)} situazioni × ${String(SAMPLES)} campioni, 3 raccolte`,
        "A→B:",
        summary(measureAll(a, b)),
        "A→C:",
        summary(measureAll(a, c)),
        "B→C:",
        summary(measureAll(b, c)),
      ];
      console.log(lines.join("\n"));
      expect(runs).toHaveLength(3);
    },
  );

  it.runIf(MODE === "compare")(
    "il candidato non fa derivare il carattere oltre le soglie calibrate",
    async () => {
      const file = parseThresholdsFile(JSON.parse(readFileSync(THRESHOLDS_PATH, "utf8")));
      // un verdetto senza soglie calibrate non si dà: sarebbe un numero scelto a caso
      if (file.status !== "calibrated") throw new Error("soglie non calibrate: far girare prima UGO_CHARACTER_MODE=calibrate");
      const thresholds = file.thresholds;

      const approved = await collect(llmFor(APPROVED), embedder(), SAMPLES);
      const candidate = await collect(llmFor(CANDIDATE), embedder(), SAMPLES);
      const measures = measureAll(approved, candidate);
      const verdict = characterVerdict(measures, thresholds);
      console.log(
        [
          `CARATTERE ${APPROVED} → ${CANDIDATE} — ${String(SAMPLES)} campioni`,
          summary(measures),
          verdict.ok ? "VERDETTO: il carattere regge" : `VERDETTO: il carattere DERIVA\n${verdict.reasons.map((r) => `  - ${r}`).join("\n")}`,
        ].join("\n"),
      );
      expect(verdict.reasons).toEqual([]);
    },
  );
});
