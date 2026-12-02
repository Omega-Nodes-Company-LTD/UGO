import { type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import {
  accounts,
  createDbClient,
  exchangeRates,
  runMigrations,
  subscriptionPlans,
  subscriptionReceipts,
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
 * Le ricevute, il mese in corso proporzionato e il cambio giorno per giorno (UGOMKT-7, ADR-136), su un Postgres vero
 * con il server che gira come `ugo_app` (il ruolo soggetto alla RLS). Importi e tassi sono di PROVA (piano 30 €):
 * NON sono il prezzo né il cambio del progetto.
 *
 * «Incassato» vuol dire REGISTRATO dall'operatore: nessuna banca lo verifica.
 */

const APP_PASSWORD = "app-pw-ricevute";
const PREV = previousMonth(monthOf(todayInHouse()));

let pg: StartedPostgreSqlContainer;
let owner: DbClient;
let appDb: DbClient;
let app: FastifyInstance;
let a: TestHouse;
let b: TestHouse;
let ownerA: string;

const call = (method: "GET" | "POST" | "PUT", url: string, token: string | null, payload?: unknown) =>
  app.inject({
    method,
    url,
    ...(token !== null && { headers: { authorization: `Bearer ${token}` } }),
    ...(payload !== undefined && { payload: payload as object }),
  });
const op = (method: "GET" | "POST" | "PUT", url: string, payload?: unknown) => call(method, url, OPERATOR, payload);
const receipt = (house: TestHouse, body: Record<string, unknown>) =>
  op("POST", `/v1/receipts?account=${house.id}`, { periodMonth: PREV, amountEur: 30, receivedOn: todayInHouse(), ...body });
const view = async (house: TestHouse, token = OPERATOR): Promise<CostsView> =>
  (await call("GET", `/v1/costs?account=${house.id}`, token)).json<CostsView>();
const dayOf = (month: string, day: number): string => `${month}-${String(day).padStart(2, "0")}`;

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

  a = await createHouse(owner, "casa-ricevute-a");
  b = await createHouse(owner, "casa-ricevute-b");
  ownerA = (await issueToken(owner, { accountId: a.id, role: "owner", label: "owner a" })).token;
  app = buildCostApp(appDb);
  await op("PUT", "/v1/plans/base", { label: "Base", monthlyPriceEur: 30 });
  await op("PUT", `/v1/account/subscription?account=${a.id}`, { status: "active", plan: "base" });
}, 240_000);

afterAll(async () => {
  await app.close();
  await owner.$client.end();
  await appDb.$client.end();
  await pg.stop();
});

describe("POST /v1/receipts e GET /v1/receipts — solo l'operatore", () => {
  it.each([
    ["GET", "/v1/receipts"],
    ["POST", "/v1/receipts"],
  ] as const)("%s: il proprietario di una casa riceve 403 e senza token 401", async (method, url) => {
    const body = method === "POST" ? { periodMonth: PREV, amountEur: 30, receivedOn: todayInHouse() } : undefined;
    expect((await call(method, `${url}?account=${a.id}`, ownerA, body)).statusCode).toBe(403);
    expect((await call(method, `${url}?account=${a.id}`, null, body)).statusCode).toBe(401);
  });

  it("registra una ricevuta e la legge", async () => {
    expect((await receipt(a, { documentRef: "FATT-2026/11" })).statusCode).toBe(201);
    const list = (await op("GET", `/v1/receipts?account=${a.id}`)).json<{ receipts: { amountEur: number; documentRef: string | null; kind: string }[]; note: string }>();
    expect(list.receipts[0]).toMatchObject({ amountEur: 30, documentRef: "FATT-2026/11", kind: "receipt" });
    expect(list.note).toContain("non sono verificate da una banca");
  });

  it("nel giornale c'è l'id della ricevuta e non l'importo né il riferimento (con un token operatore vero: quello del segreto condiviso non ha un id di token)", async () => {
    const real = (await issueToken(owner, { accountId: null, role: "operator", label: "operatore vero" })).token;
    const saved = await call("POST", `/v1/receipts?account=${a.id}`, real, { periodMonth: PREV, amountEur: 31.5, receivedOn: todayInHouse(), documentRef: "RIF-SEGRETO-5" });
    expect(saved.statusCode).toBe(201);
    const id = saved.json<{ receipt: { id: string } }>().receipt.id;
    const audit = await owner.execute<{ verb: string; resource_id: string }>(sql`select verb, resource_id from audit_log where verb = 'receipt_recorded'`);
    expect(audit.map((row) => row.resource_id)).toContain(id);
    expect(JSON.stringify(audit)).not.toContain("RIF-SEGRETO-5");
    expect(JSON.stringify(audit)).not.toContain("31.5");
    // e anche il listino, il cambio e lo stato dell'abbonamento lasciano la loro riga (una riga attribuita a una casa
    // fuori dalla sua transazione verrebbe scartata dal muro: per questo non portano `accountId`)
    await call("PUT", "/v1/plans/audit-plan", real, { label: "Audit", monthlyPriceEur: 12 });
    await call("PUT", "/v1/exchange-rate", real, { eurPerUsd: 0.5, date: todayInHouse() });
    await call("PUT", `/v1/account/subscription?account=${a.id}`, real, { status: "active", plan: "base" });
    const verbs = (await owner.execute<{ verb: string }>(sql`select verb from audit_log`)).map((row) => row.verb);
    for (const verb of ["plan_set", "exchange_rate_set", "account_subscription_set"]) expect(verbs, verb).toContain(verb);
  });

  it("un'altra casa non vede le ricevute di questa", async () => {
    expect((await op("GET", `/v1/receipts?account=${b.id}`)).json<{ receipts: unknown[] }>().receipts).toEqual([]);
  });

  it.each([
    ["importo zero", { amountEur: 0 }],
    ["importo negativo", { amountEur: -5 }],
    ["tre decimali", { amountEur: 10.005 }],
    ["importo come stringa", { amountEur: "30" }],
    ["data nel futuro", { receivedOn: "2999-01-01" }],
    ["data inesistente", { receivedOn: "2026-02-31" }],
    ["mese non ancora cominciato", { periodMonth: "2999-01" }],
    ["mese scritto male", { periodMonth: "2026-13" }],
    ["riferimento con spazi e un nome", { documentRef: "Mario Rossi" }],
    ["riferimento con un IBAN scritto a mano", { documentRef: "IT60 X054 2811 1010 0000 0123 456" }],
    ["tipo sconosciuto", { kind: "regalo" }],
    ["chiave sconosciuta", { descrizione: "bonifico di Mario" }],
  ])("rifiuta con 400: %s", async (_name, body) => {
    const before = (await owner.select().from(subscriptionReceipts)).length;
    expect((await receipt(a, body)).statusCode).toBe(400);
    expect((await owner.select().from(subscriptionReceipts)).length).toBe(before);
  });

  it("una casa inesistente è un 404, non una riga orfana", async () => {
    const before = (await owner.select().from(subscriptionReceipts)).length;
    const response = await op("POST", "/v1/receipts?account=00000000-0000-4000-8000-0000000000aa", { periodMonth: PREV, amountEur: 30, receivedOn: todayInHouse() });
    expect(response.statusCode).toBe(404);
    expect((await owner.select().from(subscriptionReceipts)).length).toBe(before);
  });
});

describe("il muro delle ricevute, e solo inserimenti", () => {
  it("sotto ugo_app una transazione di casa non legge né scrive le ricevute; quella dell'operatore sì", async () => {
    expect(await withAccount(appDb, a.id, (tx) => tx.select().from(subscriptionReceipts))).toEqual([]);
    await expect(
      withAccount(appDb, a.id, (tx) =>
        tx.insert(subscriptionReceipts).values({ accountId: a.id, periodMonth: PREV, amountEur: "1.00", receivedOn: todayInHouse() }),
      ),
    ).rejects.toThrow();
    expect((await withOperator(appDb, (tx) => tx.select().from(subscriptionReceipts))).length).toBeGreaterThan(0);
    expect(await appDb.select().from(subscriptionReceipts)).toEqual([]);
  });

  it("UPDATE e DELETE sono negati anche all'operatore: un errore si corregge con uno storno", async () => {
    await expect(withOperator(appDb, (tx) => tx.update(subscriptionReceipts).set({ amountEur: "999.00" }))).rejects.toThrow();
    await expect(withOperator(appDb, (tx) => tx.delete(subscriptionReceipts))).rejects.toThrow();
  });

  it("i vincoli sono del database: un riferimento con spazi o un importo zero non entrano nemmeno con l'owner", async () => {
    await expect(
      owner.insert(subscriptionReceipts).values({ accountId: a.id, periodMonth: PREV, amountEur: "5.00", receivedOn: todayInHouse(), documentRef: "ha spazi" }),
    ).rejects.toThrow();
    await expect(owner.insert(subscriptionReceipts).values({ accountId: a.id, periodMonth: PREV, amountEur: "0.00", receivedOn: todayInHouse() })).rejects.toThrow();
  });

  it("se una casa sparisse l'importo resta, scollegato (on delete set null): nessun codice la cancella, ma il vincolo c'è", async () => {
    const [gone] = await owner.insert(accounts).values({ slug: "casa-effimera", name: "Effimera" }).returning({ id: accounts.id });
    const id = gone?.id ?? "";
    await owner.insert(subscriptionReceipts).values({ accountId: id, periodMonth: PREV, amountEur: "7.00", receivedOn: todayInHouse(), documentRef: "TMP-1" });
    await owner.delete(accounts).where(eq(accounts.id, id));
    const rows = await owner.select().from(subscriptionReceipts).where(eq(subscriptionReceipts.documentRef, "TMP-1"));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.accountId).toBeNull();
  });
});

describe("l'incassato nel margine: ricevute − storni, solo per l'operatore", () => {
  let c: TestHouse;
  beforeAll(async () => {
    // una casa tutta sua: le ricevute degli altri test non entrano nel conto
    c = await createHouse(owner, "casa-ricevute-c");
    await op("PUT", `/v1/account/subscription?account=${c.id}`, { status: "active", plan: "base" });
    await op("PUT", "/v1/exchange-rate", { eurPerUsd: 0.5, date: todayInHouse() });
    await spendOn(owner, c, dayOf(PREV, 15), "10.000000");
    await receipt(c, { amountEur: 30 });
  });

  it("incassato 30 € registrato: nessun divario, e la casa attiva non è «senza incasso»", async () => {
    const month = (await view(c)).commercial?.lastCompleteMonth;
    expect(month).toMatchObject({ month: PREV, expectedRevenueEur: 30, collectedEur: 30, gapEur: 0, activeUnpaid: false, collectedMarginEur: 25 });
  });

  it("uno storno lo riduce: ricevute − storni (30 − 10 = 20), e il divario è quello che manca", async () => {
    await receipt(c, { kind: "reversal", amountEur: 10, documentRef: "STORNO-1" });
    expect((await view(c)).commercial?.lastCompleteMonth).toMatchObject({ collectedEur: 20, gapEur: 10 });
  });

  it("senza nessuna ricevuta per il mese: la casa attiva è segnalata, e il mese in corso NO (la ricevuta può non essere ancora arrivata)", async () => {
    const view2 = await view(b);
    expect(view2.commercial?.lastCompleteMonth.activeUnpaid).toBe(false); // b non ha un piano né è attiva
    await op("PUT", `/v1/account/subscription?account=${b.id}`, { status: "active", plan: "base" });
    const { commercial } = await view(b);
    expect(commercial?.lastCompleteMonth).toMatchObject({ activeUnpaid: true, collectedEur: 0, gapEur: 30 });
    expect(commercial?.currentMonth.activeUnpaid).toBe(false);
  });

  it("il proprietario della casa non riceve nessun importo incassato: il campo `commercial` non esiste", async () => {
    const response = await call("GET", `/v1/costs?account=${a.id}`, ownerA);
    expect(response.json<CostsView>()).not.toHaveProperty("commercial");
    for (const secret of ["collectedEur", "gapEur", "FATT-2026", "STORNO-1"]) expect(response.body).not.toContain(secret);
  });
});

describe("il mese in corso, proporzionato e senza estrapolare", () => {
  it("il ricavo atteso è il prezzo × giorni trascorsi ÷ giorni del mese, contro la spesa fin qui", async () => {
    const today = todayInHouse();
    const day = Number(today.slice(8, 10));
    const days = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate();
    await spendOn(owner, a, today, "4.000000");
    const { currentMonth } = (await view(a)).commercial ?? {};
    expect(currentMonth).toMatchObject({ provisional: true, prorated: true, costUsd: 4 });
    expect(currentMonth?.expectedRevenueEur).toBeCloseTo((30 * day) / days, 6);
    // la spesa è quella di oggi: 4 $ × 0,5 = 2 €. Niente estrapolata a fine mese
    expect(currentMonth?.costEur).toBe(2);
    expect(currentMonth?.marginEur).toBeCloseTo((30 * day) / days - 2, 6);
  });

  it("l'ultimo mese completo non è proporzionato", async () => {
    expect((await view(a)).commercial?.lastCompleteMonth).toMatchObject({ prorated: false, expectedRevenueEur: 30 });
  });
});

describe("il cambio in vigore ogni giorno", () => {
  beforeAll(async () => {
    // storia dei tassi nota, in un mese passato lontano dai tassi di oggi: 0,50 fino al 9, 0,80 dal 10 (valori di prova)
    await owner.delete(exchangeRates);
    await owner.insert(exchangeRates).values([
      { eurPerUsd: "0.500000", rateDate: dayOf(PREV, 1), source: "manual" },
      { eurPerUsd: "0.800000", rateDate: dayOf(PREV, 10), source: "ecb" },
    ]);
    await owner.execute(sql`delete from budget_ledger where account_id = ${a.id}`);
    await spendOn(owner, a, dayOf(PREV, 5), "10.000000"); // × 0,5 = 5 €
    await spendOn(owner, a, dayOf(PREV, 20), "10.000000"); // × 0,8 = 8 €
  });

  it("ogni giorno usa il tasso in vigore quel giorno: 5 + 8 = 13 €, non 16 (tutto al tasso più recente) né 10 (al primo)", async () => {
    const month = (await view(a)).commercial?.lastCompleteMonth;
    expect(month).toMatchObject({ costUsd: 20, costEur: 13 });
    expect(month?.costEur).not.toBe(16);
    expect(month?.conversion).toMatchObject({ ratesUsed: 2, maxStaleDays: 10, daysBeforeFirstRate: 0 });
  });

  it("i giorni di spesa precedenti al primo tasso salvato usano il primo e vengono contati", async () => {
    await owner.delete(exchangeRates);
    await owner.insert(exchangeRates).values({ eurPerUsd: "0.500000", rateDate: dayOf(PREV, 8), source: "manual" });
    const month = (await view(a)).commercial?.lastCompleteMonth;
    expect(month?.conversion.daysBeforeFirstRate).toBe(1); // il giorno 5, prima del tasso dell'8
    expect(month?.costEur).toBe(10); // 20 $ × 0,5 con il solo tasso disponibile
  });

  it("senza nessun tasso: nessun costo in euro e nessun margine, con il motivo", async () => {
    await owner.delete(exchangeRates);
    expect((await view(a)).commercial?.lastCompleteMonth).toMatchObject({ state: "no_rate", costEur: null, marginEur: null });
  });
});

describe("il piano e il listino restano dell'operatore", () => {
  it("un piano disattivato ma ancora assegnato continua a contare per le case che lo hanno", async () => {
    await op("PUT", "/v1/plans/base", { label: "Base", monthlyPriceEur: 30, active: false });
    expect((await view(a)).commercial?.plan).toMatchObject({ code: "base", active: false, monthlyPriceEur: 30 });
    await owner.update(subscriptionPlans).set({ active: true }).where(eq(subscriptionPlans.code, "base"));
  });
});
