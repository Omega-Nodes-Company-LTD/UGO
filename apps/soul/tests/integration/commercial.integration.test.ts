import { readFile } from "node:fs/promises";
import { type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import {
  accounts,
  createDbClient,
  exchangeRates,
  runMigrations,
  subscriptionPlans,
  withAccount,
  withOperator,
  type DbClient,
} from "@ugo/db";
import { startPostgres } from "@ugo/factories";
import { monthOf, previousMonth } from "@ugo/memory";
import { eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { issueToken } from "../../src/services/tenantAuth.js";
import { buildCostApp, OPERATOR, spendOn, todayInHouse, type CostsView } from "./helpers/costApp.js";
import { createHouse, type TestHouse } from "./helpers/tenancy.js";

/**
 * Il listino, il cambio e il margine per casa (UGOMKT-7, ADR-135), su un Postgres vero.
 *
 * Il server gira come `ugo_app`, il ruolo a cui la sicurezza per riga si applica DAVVERO (come in produzione):
 * con la connessione dell'owner il muro del listino non si vedrebbe. I numeri sono di PROVA (prezzo 30 €,
 * cambio 0,5), scelti perché il conto si faccia a mente: NON sono il prezzo né il cambio del progetto.
 */

const APP_PASSWORD = "app-pw-listino";
const ECB_REAL = () => readFile(new URL("../fixtures/ecb-eurofxref-daily.xml", import.meta.url), "utf8");

let pg: StartedPostgreSqlContainer;
let owner: DbClient;
let appDb: DbClient;
let app: FastifyInstance;
let a: TestHouse;
let b: TestHouse;
let ownerA: string;
let ecbBody = "";
let ecbStatus = 200;

const fetcher = (() => Promise.resolve(new Response(ecbBody, { status: ecbStatus }))) as typeof fetch;
const call = (method: "GET" | "PUT" | "POST", url: string, token: string | null, payload?: unknown) =>
  app.inject({
    method,
    url,
    ...(token !== null && { headers: { authorization: `Bearer ${token}` } }),
    ...(payload !== undefined && { payload: payload as object }),
  });
const op = (method: "GET" | "PUT" | "POST", url: string, payload?: unknown) => call(method, url, OPERATOR, payload);
const view = async (house: TestHouse, token = OPERATOR): Promise<CostsView> =>
  (await call("GET", `/v1/costs?account=${house.id}`, token)).json<CostsView>();
const rowCount = async (): Promise<number> => (await owner.select().from(exchangeRates)).length;

beforeAll(async () => {
  const postgres = await startPostgres();
  pg = postgres.container;
  await runMigrations(postgres.url);
  owner = createDbClient(postgres.url);
  await owner.execute(sql.raw(`ALTER ROLE ugo_app LOGIN PASSWORD '${APP_PASSWORD}'`));
  const appUrl = new URL(postgres.url);
  appUrl.username = "ugo_app";
  appUrl.password = APP_PASSWORD;
  appDb = createDbClient(appUrl.toString());

  a = await createHouse(owner, "casa-listino-a");
  b = await createHouse(owner, "casa-listino-b");
  ownerA = (await issueToken(owner, { accountId: a.id, role: "owner", label: "owner a" })).token;
  ecbBody = await ECB_REAL();
  app = buildCostApp(appDb, { exchangeRateFetcher: fetcher });
}, 240_000);

afterAll(async () => {
  await app.close();
  await owner.$client.end();
  await appDb.$client.end();
  await pg.stop();
});

describe("il listino parte vuoto, e solo l'operatore lo tocca", () => {
  it("nessun piano e nessun cambio precreati: le cifre le decide l'operatore", async () => {
    expect((await op("GET", "/v1/plans")).json<{ plans: unknown[] }>().plans).toEqual([]);
    expect((await op("GET", "/v1/exchange-rate")).json<{ latest: unknown }>().latest).toBeNull();
  });

  it.each([
    ["GET", "/v1/plans"],
    ["PUT", "/v1/plans/base"],
    ["GET", "/v1/exchange-rate"],
    ["PUT", "/v1/exchange-rate"],
    ["POST", "/v1/exchange-rate/refresh"],
  ] as const)("%s %s: il proprietario di una casa riceve 403 e senza token 401", async (method, url) => {
    const body = method === "GET" ? undefined : { label: "x", monthlyPriceEur: 10, eurPerUsd: 1, date: todayInHouse() };
    expect((await call(method, url, ownerA, body)).statusCode).toBe(403);
    expect((await call(method, url, null, body)).statusCode).toBe(401);
  });
});

describe("PUT /v1/plans/:code", () => {
  it("crea, aggiorna e disattiva un piano; il prezzo è IVA esclusa, per casa", async () => {
    expect((await op("PUT", "/v1/plans/base", { label: "Base", monthlyPriceEur: 30 })).statusCode).toBe(200);
    expect((await op("PUT", "/v1/plans/base", { label: "Base", monthlyPriceEur: 29.99 })).statusCode).toBe(200);
    const plans = (await op("GET", "/v1/plans")).json<{ plans: { code: string; monthlyPriceEur: number; active: boolean }[] }>().plans;
    expect(plans).toEqual([{ code: "base", label: "Base", monthlyPriceEur: 29.99, active: true }]);
    await op("PUT", "/v1/plans/base", { label: "Base", monthlyPriceEur: 30, active: false });
    expect((await op("GET", "/v1/plans")).json<{ plans: { active: boolean }[] }>().plans[0]?.active).toBe(false);
    await op("PUT", "/v1/plans/base", { label: "Base", monthlyPriceEur: 30 }); // di nuovo attivo (default)
  });

  it.each([
    ["codice con maiuscole", "/v1/plans/Base", { label: "x", monthlyPriceEur: 10 }],
    ["codice troppo lungo", `/v1/plans/${"a".repeat(41)}`, { label: "x", monthlyPriceEur: 10 }],
    ["prezzo zero", "/v1/plans/zero", { label: "x", monthlyPriceEur: 0 }],
    ["prezzo negativo", "/v1/plans/neg", { label: "x", monthlyPriceEur: -5 }],
    ["tre decimali", "/v1/plans/dec", { label: "x", monthlyPriceEur: 10.005 }],
    ["prezzo come stringa", "/v1/plans/str", { label: "x", monthlyPriceEur: "10" }],
    ["nome vuoto", "/v1/plans/vuoto", { label: "  ", monthlyPriceEur: 10 }],
    ["chiave sconosciuta (un prezzo per gosino)", "/v1/plans/gos", { label: "x", monthlyPriceEur: 10, perGosino: true }],
  ])("rifiuta con 400: %s", async (_name, url, body) => {
    expect((await op("PUT", url, body)).statusCode).toBe(400);
  });

  it("il database stesso rifiuta un prezzo zero o un codice storto (non solo la rotta)", async () => {
    await expect(owner.insert(subscriptionPlans).values({ code: "dbzero", label: "x", monthlyPriceEur: "0.00" })).rejects.toThrow();
    await expect(owner.insert(subscriptionPlans).values({ code: "Maiusc", label: "x", monthlyPriceEur: "5.00" })).rejects.toThrow();
  });
});

describe("il muro del listino: una casa non lo vede", () => {
  it("sotto ugo_app, la transazione di UNA casa non legge i piani e il cambio; quella dell'operatore sì", async () => {
    await op("PUT", "/v1/exchange-rate", { eurPerUsd: 0.5, date: todayInHouse() });
    expect(await withAccount(appDb, a.id, (tx) => tx.select().from(subscriptionPlans))).toEqual([]);
    expect(await withAccount(appDb, a.id, (tx) => tx.select().from(exchangeRates))).toEqual([]);
    expect((await withOperator(appDb, (tx) => tx.select().from(subscriptionPlans))).length).toBeGreaterThan(0);
    expect((await withOperator(appDb, (tx) => tx.select().from(exchangeRates))).length).toBeGreaterThan(0);
  });

  it("e una casa non può scriverci: l'inserimento è rifiutato dalla politica", async () => {
    await expect(
      withAccount(appDb, a.id, (tx) => tx.insert(subscriptionPlans).values({ code: "furbo", label: "x", monthlyPriceEur: "1.00" })),
    ).rejects.toThrow();
    expect(await owner.select().from(subscriptionPlans).where(eq(subscriptionPlans.code, "furbo"))).toEqual([]);
  });

  it("senza nessun contesto (né casa né operatore) nemmeno ugo_app vede niente", async () => {
    expect(await appDb.select().from(subscriptionPlans)).toEqual([]);
  });

  it("la storia dei tassi non si riscrive: UPDATE e DELETE sono negati anche all'operatore", async () => {
    await expect(withOperator(appDb, (tx) => tx.update(exchangeRates).set({ eurPerUsd: "9.000000" }))).rejects.toThrow();
    await expect(withOperator(appDb, (tx) => tx.delete(exchangeRates))).rejects.toThrow();
  });
});

describe("il cambio", () => {
  it("a mano: valido, e una correzione è un'altra riga (la storia resta)", async () => {
    const before = await rowCount();
    await op("PUT", "/v1/exchange-rate", { eurPerUsd: 0.6, date: todayInHouse() });
    expect(await rowCount()).toBe(before + 1);
    const latest = (await op("GET", "/v1/exchange-rate")).json<{ latest: { eurPerUsd: number; source: string; ageDays: number } }>().latest;
    expect(latest).toMatchObject({ eurPerUsd: 0.6, source: "manual", ageDays: 0 });
    await op("PUT", "/v1/exchange-rate", { eurPerUsd: 0.5, date: todayInHouse() });
    expect((await op("GET", "/v1/exchange-rate")).json<{ latest: { eurPerUsd: number } }>().latest.eurPerUsd).toBe(0.5);
  });

  it.each([
    ["data nel futuro", { eurPerUsd: 0.5, date: "2999-01-01" }],
    ["data inesistente", { eurPerUsd: 0.5, date: "2026-02-31" }],
    ["tasso zero", { eurPerUsd: 0, date: "2026-01-01" }],
    ["tasso negativo", { eurPerUsd: -1, date: "2026-01-01" }],
    ["data scritta male", { eurPerUsd: 0.5, date: "01/01/2026" }],
    ["chiave sconosciuta", { eurPerUsd: 0.5, date: "2026-01-01", fonte: "ecb" }],
  ])("rifiuta con 400: %s", async (_name, body) => {
    const before = await rowCount();
    expect((await op("PUT", "/v1/exchange-rate", body)).statusCode).toBe(400);
    expect(await rowCount()).toBe(before);
  });

  it("dalla BCE (risposta vera): salva euro per dollaro con la data del tasso, e chiederlo due volte non duplica", async () => {
    ecbBody = await ECB_REAL();
    ecbStatus = 200;
    const before = await rowCount();
    const first = await op("POST", "/v1/exchange-rate/refresh");
    expect(first.statusCode).toBe(200);
    expect(first.json<{ rate: { eurPerUsd: number; rateDate: string; source: string } }>().rate).toMatchObject({
      eurPerUsd: 0.916842,
      rateDate: "2026-12-01",
      source: "ecb",
    });
    expect(await rowCount()).toBe(before + 1);
    expect((await op("POST", "/v1/exchange-rate/refresh")).statusCode).toBe(200);
    expect(await rowCount()).toBe(before + 1);
  });

  it("se la BCE non risponde o risponde male: 503 e NIENTE scritto", async () => {
    const before = await rowCount();
    ecbStatus = 503;
    expect((await op("POST", "/v1/exchange-rate/refresh")).statusCode).toBe(503);
    ecbStatus = 200;
    ecbBody = "<html>429</html>";
    const bad = await op("POST", "/v1/exchange-rate/refresh");
    expect(bad.statusCode).toBe(503);
    expect(bad.json<{ detail: string }>().detail).toContain("forma attesa");
    expect(await rowCount()).toBe(before);
    ecbBody = await ECB_REAL();
  });

  it("«l'ultimo» è per data del tasso: un tasso a mano di oggi batte quello BCE di ieri", async () => {
    await op("POST", "/v1/exchange-rate/refresh"); // BCE, 2026-12-01
    await op("PUT", "/v1/exchange-rate", { eurPerUsd: 0.7, date: todayInHouse() });
    expect((await op("GET", "/v1/exchange-rate")).json<{ latest: { eurPerUsd: number; source: string } }>().latest).toMatchObject({
      eurPerUsd: 0.7,
      source: "manual",
    });
  });
});

describe("l'abbonamento sceglie dal listino", () => {
  const assign = (house: TestHouse, plan: string | null) =>
    op("PUT", `/v1/account/subscription?account=${house.id}`, { status: "active", plan });

  it("un piano inesistente o disattivato è un 400; uno attivo si assegna; null lo toglie", async () => {
    expect((await assign(a, "non-esiste")).statusCode).toBe(400);
    await op("PUT", "/v1/plans/vecchio", { label: "Vecchio", monthlyPriceEur: 10, active: false });
    expect((await assign(a, "vecchio")).statusCode).toBe(400);
    expect((await assign(a, "base")).statusCode).toBe(200);
    expect((await owner.select({ p: accounts.subscriptionPlan }).from(accounts).where(eq(accounts.id, a.id)))[0]?.p).toBe("base");
    expect((await assign(a, null)).statusCode).toBe(200);
    expect((await owner.select({ p: accounts.subscriptionPlan }).from(accounts).where(eq(accounts.id, a.id)))[0]?.p).toBeNull();
    await assign(a, "base");
  });

  it("un piano in uso non si cancella: la chiave esterna lo impedisce", async () => {
    await expect(owner.delete(subscriptionPlans).where(eq(subscriptionPlans.code, "base"))).rejects.toThrow();
  });

  it("l'owner di una casa non assegna un piano: 403", async () => {
    const attempt = await call("PUT", `/v1/account/subscription?account=${a.id}`, ownerA, { status: "active", plan: "base" });
    expect(attempt.statusCode).toBe(403);
  });
});

describe("GET /v1/costs: il margine di una casa, solo per l'operatore", () => {
  const today = todayInHouse();
  const lastMonth = previousMonth(monthOf(today));

  beforeAll(async () => {
    await op("PUT", "/v1/plans/base", { label: "Base", monthlyPriceEur: 30 });
    await spendOn(owner, a, `${lastMonth}-15`, "10.000000"); // ultimo mese completo: 10 $
    await spendOn(owner, a, today, "4.000000"); // mese in corso: 4 $ (provvisorio)
    await spendOn(owner, b, `${lastMonth}-15`, "2.000000");
    await op("PUT", "/v1/account/subscription?account=" + a.id, { status: "active", plan: "base" });
  });

  it("ultimo mese completo e mese in corso (provvisorio): ricavo atteso − costo, con il cambio dell'operatore", async () => {
    // ADR-136: ogni giorno usa il tasso in vigore quel giorno; i test di sopra hanno lasciato altri tassi, e qui serve
    // una storia nota: un solo tasso (0,5), che vale per tutti i giorni (i precedenti usano il primo disponibile)
    await owner.delete(exchangeRates);
    await op("PUT", "/v1/exchange-rate", { eurPerUsd: 0.5, date: today });
    const { commercial } = await view(a);
    expect(commercial?.plan).toEqual({ code: "base", label: "Base", monthlyPriceEur: 30, active: true });
    expect(commercial?.rate).toMatchObject({ eurPerUsd: 0.5, source: "manual", ageDays: 0 });
    // 10 $ × 0,5 = 5 €; 30 − 5 = 25 € (83,3%)
    expect(commercial?.lastCompleteMonth).toMatchObject({
      month: lastMonth,
      provisional: false,
      state: "ok",
      costUsd: 10,
      costEur: 5,
      expectedRevenueEur: 30,
      marginEur: 25,
      marginPct: 83.3,
    });
    // 4 $ × 0,5 = 2 €. Il mese in corso è PROPORZIONATO: il prezzo vale i giorni trascorsi, non l'intero (ADR-136)
    const elapsed = Number(today.slice(8, 10));
    const monthDays = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate();
    expect(commercial?.currentMonth).toMatchObject({ month: monthOf(today), provisional: true, prorated: true, costEur: 2 });
    expect(commercial?.currentMonth.expectedRevenueEur).toBeCloseTo((30 * elapsed) / monthDays, 6);
    expect(commercial?.currentMonth.marginEur).toBeCloseTo((30 * elapsed) / monthDays - 2, 6);
    expect(commercial?.basis).toContain("registrato dall'operatore, non verificato da una banca");
    expect(commercial?.basis).toContain("sovrastima");
  });

  it("senza piano non c'è margine; con un abbonamento non `active` il ricavo atteso è 0 e il margine è il costo cambiato di segno", async () => {
    expect((await view(b)).commercial?.lastCompleteMonth).toMatchObject({ state: "no_plan", marginEur: null, costEur: 1 });
    await op("PUT", `/v1/account/subscription?account=${a.id}`, { status: "trial", plan: "base" });
    expect((await view(a)).commercial?.lastCompleteMonth).toMatchObject({ state: "not_active", expectedRevenueEur: 0, marginEur: -5, marginPct: null });
    await op("PUT", `/v1/account/subscription?account=${a.id}`, { status: "active", plan: "base" });
  });

  it("senza cambio non si calcola né il costo in euro né il margine, e lo stato dice cosa manca", async () => {
    await owner.delete(exchangeRates);
    const { commercial } = await view(a);
    expect(commercial?.rate).toBeNull();
    expect(commercial?.lastCompleteMonth).toMatchObject({ state: "no_rate", costEur: null, marginEur: null, expectedRevenueEur: 30 });
    await op("PUT", "/v1/exchange-rate", { eurPerUsd: 0.5, date: today });
  });

  it("il proprietario della casa NON riceve `commercial`: il campo non esiste, e nessun prezzo trapela", async () => {
    const response = await call("GET", `/v1/costs?account=${a.id}`, ownerA);
    expect(response.statusCode).toBe(200);
    const text = response.body;
    expect(response.json<CostsView>()).not.toHaveProperty("commercial");
    for (const secret of ["monthlyPriceEur", "expectedRevenueEur", "marginEur", "Base", "eurPerUsd"]) expect(text).not.toContain(secret);
    // il suo costo lo vede, come prima
    expect(response.json<CostsView>().months.length).toBeGreaterThan(0);
  });

  it("isolamento: il margine di una casa non contiene la spesa dell'altra", async () => {
    // A spende 10 $ nell'ultimo mese, B 2 $: se la lettura non fosse della sola casa, A varrebbe 12
    expect((await view(a)).commercial?.lastCompleteMonth.costUsd).toBe(10);
    expect((await view(b)).commercial?.lastCompleteMonth.costUsd).toBe(2);
  });

});
