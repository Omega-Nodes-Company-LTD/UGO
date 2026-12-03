import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import {
  accounts,
  auditLog,
  createDbClient,
  paymentEvents,
  runMigrations,
  subscriptionPlans,
  subscriptionReceipts,
  withAccount,
  withOperator,
  type DbClient,
} from "@ugo/db";
import { startPostgres } from "@ugo/factories";
import { eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildServer } from "../../src/server.js";
import { issueToken } from "../../src/services/tenantAuth.js";
import { createHouse, type TestHouse } from "./helpers/tenancy.js";

/**
 * Il ciclo dell'abbonamento (ADR-139) **sotto `ugo_app`**, il ruolo a cui la sicurezza per riga si applica davvero
 * (come in produzione). L'altro test del ciclo gira come proprietario delle tabelle e non può vedere se un muro
 * manca: qui il server e il database sono quelli di produzione, e un muro sbagliato si vede come un 500 o come
 * una riga che non c'è.
 *
 * Il rischio che questo test tiene fermo: la transazione del ciclo dichiara DUE contesti (la casa, per lo stato; l'operatore,
 * per piano, ricevute ed eventi). Se uno dei due non passasse, la rotta risponderebbe bene a un test da proprietario e
 * male in produzione.
 */

const APP_PASSWORD = "app-pw-ciclo";
const COLLECTOR = "k".repeat(48);
const DAY = 86_400_000;

let pg: StartedPostgreSqlContainer;
let owner: DbClient;
let appDb: DbClient;
let app: FastifyInstance;
let casa: TestHouse;
let token: string;

const call = (method: "GET" | "POST", url: string, bearer: string | null, payload?: unknown) =>
  app.inject({
    method,
    url,
    ...(bearer !== null && { headers: { authorization: `Bearer ${bearer}` } }),
    ...(payload !== undefined && { payload: payload as object }),
  });
const event = (id: string, extra: Record<string, unknown> = {}) =>
  call("POST", "/v1/subscription-events", COLLECTOR, {
    type: "paid",
    eventId: id,
    accountId: casa.id,
    providerRef: `in_rls_${id}`,
    periodMonth: "2026-12",
    amountEur: "10.00",
    paidThrough: new Date(Date.now() + 30 * DAY).toISOString(),
    ...extra,
  });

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

  casa = await createHouse(owner, "casa-ciclo-rls");
  token = (await issueToken(owner, { accountId: casa.id, role: "owner", label: "owner" })).token;
  await owner.insert(subscriptionPlans).values({ code: "base", label: "Base", monthlyPriceEur: "10.00" });
  app = buildServer({
    db: appDb,
    mqtt: { url: "mqtt://127.0.0.1:1" },
    logger: false,
    features: {
      chat: undefined as never,
      psyche: undefined as never,
      internalToken: "operatore",
      collectorToken: COLLECTOR,
      payments: { trialDays: 30, withdrawalDays: 14 },
      gosini: {},
    },
  });
  await app.ready();
}, 240_000);

afterAll(async () => {
  await app.close();
  await appDb.$client.end();
  await owner.$client.end();
  await pg.stop();
});

describe("il ciclo sotto ugo_app", () => {
  it("la prova: il piano si legge dal listino (dell'operatore) dentro la transazione della casa", async () => {
    const response = await call("POST", "/v1/account/subscription/trial", token, { plan: "base" });
    expect(response.statusCode, response.body).toBe(201);
    const [row] = await owner.select().from(accounts).where(eq(accounts.id, casa.id));
    expect(row).toMatchObject({ subscriptionStatus: "trial", subscriptionPlan: "base" });
  });

  it("`paid`: lo stato della casa, il registro e la ricevuta si scrivono nella stessa transazione, e il giornale resta", async () => {
    const response = await event("rls1");
    expect(response.statusCode, response.body).toBe(200);
    const [row] = await owner.select().from(accounts).where(eq(accounts.id, casa.id));
    expect(row?.subscriptionStatus).toBe("active");
    expect(await owner.select().from(subscriptionReceipts).where(eq(subscriptionReceipts.accountId, casa.id))).toHaveLength(1);
    expect(await owner.select().from(paymentEvents).where(eq(paymentEvents.providerEventId, "rls1"))).toHaveLength(1);
    // il giornale non scarta la riga in silenzio (era il buco di UGOMKT-7): c'è, senza `account_id`
    const audit = await owner.select().from(auditLog).where(eq(auditLog.resourceId, casa.id));
    expect(audit.map((r) => r.verb)).toContain("subscription_event");
  });

  it("lo stesso evento ripetuto, sotto ugo_app, è ancora una risposta e non una seconda ricevuta", async () => {
    const again = await event("rls1");
    expect(again.json()).toEqual({ replayed: true });
    expect(await owner.select().from(subscriptionReceipts).where(eq(subscriptionReceipts.accountId, casa.id))).toHaveLength(1);
  });

  it("la lettura e il recesso funzionano sotto ugo_app", async () => {
    const read = await call("GET", "/v1/account/subscription", token);
    expect(read.json()).toMatchObject({ status: "active", withdrawalDays: 14 });
    const withdrawn = await call("POST", "/v1/account/subscription/withdraw", token, {});
    expect(withdrawn.statusCode, withdrawn.body).toBe(200);
    const [row] = await owner.select().from(accounts).where(eq(accounts.id, casa.id));
    expect(row?.subscriptionStatus).toBe("cancelled");
  });
});

describe("i muri di `payment_events` e delle ricevute, sotto ugo_app", () => {
  it("la transazione di UNA casa non vede il registro né le ricevute: solo quella dell'operatore", async () => {
    expect(await withAccount(appDb, casa.id, (tx) => tx.select().from(paymentEvents))).toHaveLength(0);
    expect(await withAccount(appDb, casa.id, (tx) => tx.select().from(subscriptionReceipts))).toHaveLength(0);
    expect((await withOperator(appDb, (tx) => tx.select().from(paymentEvents))).length).toBeGreaterThan(0);
  });

  it("la casa non può scrivere nel registro (nemmeno un evento finto), e senza contesto nessuno vede niente", async () => {
    await expect(
      withAccount(appDb, casa.id, (tx) =>
        tx.insert(paymentEvents).values({ providerEventId: "finto", type: "paid", accountId: casa.id }),
      ),
    ).rejects.toThrow();
    expect(await appDb.select().from(paymentEvents)).toHaveLength(0);
  });

  it("il registro è insert-only: nemmeno l'operatore riscrive o cancella un evento visto", async () => {
    await expect(withOperator(appDb, (tx) => tx.update(paymentEvents).set({ type: "canceled" }))).rejects.toThrow();
    await expect(withOperator(appDb, (tx) => tx.delete(paymentEvents))).rejects.toThrow();
  });
});
