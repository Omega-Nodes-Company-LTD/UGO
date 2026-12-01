import { type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { accounts, budgetLedger, createDbClient, type DbClient, runMigrations } from "@ugo/db";
import { startPostgres } from "@ugo/factories";
import {
  DEFAULT_CHAT_MODEL,
  DEFAULT_EMBED_MODEL,
  DEFAULT_STT_MODEL,
  DEFAULT_TTS_MODEL,
  DEFAULT_VISION_MODEL,
} from "@ugo/memory";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildServer } from "../../src/server.js";
import { addGosino, createHouse, type TestHouse } from "./helpers/tenancy.js";

/**
 * Il costo reale per gosino (UGOMKT-7), su un Postgres vero.
 *
 * I numeri sono scelti perché la media e la mediana DIFFERISCANO (una creatura spende molto più
 * delle altre) e perché un errore di perimetro si veda: una casa accanto spende 99 dollari, e se
 * la lettura non fosse della sola casa chiamante quei 99 comparirebbero nella nostra bolletta.
 */

const TOKEN = "operator-token";
const OLD_MODEL = "anthropic/un-modello-che-non-usiamo-piu";
const ALERT_DAYS = 2;

let pg: StartedPostgreSqlContainer;
let db: DbClient;
let app: FastifyInstance;
let mine: TestHouse;
let theirs: TestHouse;
let g1: string;
let g2: string;
let g3: string;

const get = (url: string) =>
  app.inject({ method: "GET", url, headers: { authorization: `Bearer ${TOKEN}` } });

async function spend(house: TestHouse, gosinoId: string, date: string, model: string, costUsd: string): Promise<void> {
  await db.insert(budgetLedger).values({
    accountId: house.id,
    gosinoId,
    date,
    provider: "openrouter",
    model,
    costUsd,
  });
}

interface Report {
  from: string;
  dailyCapUsd: number;
  capAlertDays: number;
  months: {
    month: string;
    gosini: number;
    totalUsd: number;
    meanUsd: number;
    medianUsd: number;
    p90Usd: number;
    maxUsd: number;
    byCategory: Record<string, number>;
    perGosino: { gosinoId: string; name: string; totalUsd: number }[];
  }[];
  caps: { month: string; cappedDays: string[]; threshold: number; alert: boolean }[];
}

beforeAll(async () => {
  const postgres = await startPostgres();
  pg = postgres.container;
  await runMigrations(postgres.url);
  db = createDbClient(postgres.url);

  mine = await createHouse(db, "casa-costi");
  theirs = await createHouse(db, "casa-vicina-costi");
  g1 = mine.gosinoId;
  g2 = await addGosino(db, mine, "Nino");
  g3 = await addGosino(db, mine, "Pallino");
  // un tetto SUO, più basso di quello di processo (0,50): il giorno a tetto si misura su questo
  await db.update(accounts).set({ dailyBudgetUsd: "0.4000" }).where(eq(accounts.id, mine.id));

  // ottobre: g1 0,40 e g2 0,20. Il 10 la casa tocca il tetto ESATTAMENTE (0,30 + 0,10 = 0,40)
  await spend(mine, g1, "2026-10-10", DEFAULT_CHAT_MODEL, "0.300000");
  await spend(mine, g1, "2026-10-10", DEFAULT_TTS_MODEL, "0.100000");
  await spend(mine, g2, "2026-10-11", DEFAULT_CHAT_MODEL, "0.200000");
  // novembre: g1 0,9501 (il 2 e il 5 la casa è a tetto), g2 0,06, g3 0,02
  await spend(mine, g1, "2026-11-02", DEFAULT_CHAT_MODEL, "0.500000");
  await spend(mine, g1, "2026-11-03", DEFAULT_EMBED_MODEL, "0.000100");
  await spend(mine, g2, "2026-11-03", DEFAULT_STT_MODEL, "0.010000");
  await spend(mine, g2, "2026-11-03", OLD_MODEL, "0.050000");
  await spend(mine, g3, "2026-11-04", DEFAULT_VISION_MODEL, "0.020000");
  await spend(mine, g1, "2026-11-05", DEFAULT_CHAT_MODEL, "0.450000");
  // la casa accanto: 99 dollari in una creatura sola, e il suo tetto è quello di processo
  await spend(theirs, theirs.gosinoId, "2026-11-02", DEFAULT_CHAT_MODEL, "99.000000");

  app = buildServer({
    db,
    mqtt: { url: "mqtt://127.0.0.1:1" },
    logger: false,
    features: {
      chat: undefined as never,
      // la rotta dei costi non tocca la psiche: serve solo perché il tipo delle opzioni la chiede
      psyche: undefined as never,
      stats: {
        dailyBudgetUsd: 0.5,
        timezone: "Europe/Rome",
        costs: {
          models: {
            chat: DEFAULT_CHAT_MODEL,
            voice: DEFAULT_TTS_MODEL,
            embeddings: DEFAULT_EMBED_MODEL,
            dictation: DEFAULT_STT_MODEL,
            vision: DEFAULT_VISION_MODEL,
          },
          capAlertDays: ALERT_DAYS,
        },
      },
      gosini: {},
      internalToken: TOKEN,
    },
  });
}, 240_000);

afterAll(async () => {
  await app.close();
  await db.$client.end();
  await pg.stop();
});

const ours = async (): Promise<Report> =>
  (await get(`/v1/costs?months=24&account=${mine.id}`)).json<Report>();

describe("GET /v1/costs — quanto costa davvero ogni gosino", () => {
  it("media e mediana per mese, sulle creature della casa (e sono diverse)", async () => {
    const report = await ours();
    const [november, october] = report.months;
    expect(report.months.map((m) => m.month)).toEqual(["2026-11", "2026-10"]);

    // novembre: 0,9501 / 0,06 / 0,02. La mediana è la creatura di mezzo, la media è trascinata da g1
    expect(november?.gosini).toBe(3);
    expect(november?.totalUsd).toBe(1.0301);
    expect(november?.medianUsd).toBe(0.06);
    expect(november?.meanUsd).toBe(0.343367);
    expect(november?.maxUsd).toBe(0.9501);
    // ottobre, due creature: la mediana è la media dei due centrali
    expect(october?.gosini).toBe(2);
    expect(october?.medianUsd).toBe(0.3);
    expect(october?.meanUsd).toBe(0.3);
  });

  it("divide la spesa per categoria e un modello ignoto non fa sparire un centesimo", async () => {
    const [november, october] = (await ours()).months;
    expect(november?.byCategory).toEqual({
      chat: 0.95,
      voice: 0,
      embeddings: 0.0001,
      dictation: 0.01,
      vision: 0.02,
      other: 0.05,
    });
    expect(Object.values(november?.byCategory ?? {}).reduce((a, b) => a + b, 0)).toBeCloseTo(
      november?.totalUsd ?? -1,
      6,
    );
    expect(october?.byCategory.voice).toBe(0.1);
  });

  it("dice quale creatura ha speso quanto, con il suo nome", async () => {
    const [november] = (await ours()).months;
    expect(november?.perGosino.map((entry) => [entry.name, entry.totalUsd])).toEqual([
      ["ugo-casa-costi", 0.9501],
      ["Nino", 0.06],
      ["Pallino", 0.02],
    ]);
  });

  it("l'avviso: il tetto è quello della casa e un giorno a tetto è anche quello che lo raggiunge", async () => {
    const report = await ours();
    expect(report.dailyCapUsd).toBe(0.4);
    expect(report.capAlertDays).toBe(ALERT_DAYS);
    const [november, october] = report.caps;
    // il 2 (0,50) e il 5 (0,45) superano 0,40: due giorni, soglia due → avviso
    expect(november).toMatchObject({ month: "2026-11", cappedDays: ["2026-11-02", "2026-11-05"], alert: true });
    // il 10 ottobre fa ESATTAMENTE 0,40: è a tetto, ma un giorno solo non basta
    expect(october).toMatchObject({ month: "2026-10", cappedDays: ["2026-10-10"], alert: false });
  });

  it("non vede la casa accanto: i suoi 99 dollari non sono nella nostra bolletta, e viceversa", async () => {
    const report = await ours();
    // se la lettura non fosse della sola casa, novembre varrebbe 100,03 e non 1,03
    expect(report.months.every((m) => m.totalUsd < 2)).toBe(true);
    expect(report.months.flatMap((m) => m.perGosino.map((entry) => entry.gosinoId))).not.toContain(
      theirs.gosinoId,
    );

    const neighbour = (await get(`/v1/costs?months=24&account=${theirs.id}`)).json<Report>();
    expect(neighbour.months).toHaveLength(1);
    expect(neighbour.months[0]).toMatchObject({ gosini: 1, totalUsd: 99, meanUsd: 99, medianUsd: 99 });
    // la casa accanto non ha un tetto suo: vale quello di processo (0,50), e 99 lo supera
    expect(neighbour.dailyCapUsd).toBe(0.5);
    expect(neighbour.caps[0]?.cappedDays).toEqual(["2026-11-02"]);
  });

  it("rifiuta una finestra assurda e chi non porta il token", async () => {
    expect((await get(`/v1/costs?months=0&account=${mine.id}`)).statusCode).toBe(400);
    expect((await get(`/v1/costs?months=25&account=${mine.id}`)).statusCode).toBe(400);
    const anonymous = await app.inject({ method: "GET", url: `/v1/costs?account=${mine.id}` });
    expect(anonymous.statusCode).toBe(401);
  });
});
