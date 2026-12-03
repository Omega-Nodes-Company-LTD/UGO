import { createContext, Script } from "node:vm";
import { type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { accounts, createDbClient, type DbClient, runMigrations } from "@ugo/db";
import { startPostgres } from "@ugo/factories";
import { SUBSCRIPTION_STATUSES } from "@ugo/memory";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ADMIN_SCRIPT } from "../../src/routes/admin/script.js";
import { issueToken } from "../../src/services/tenantAuth.js";
import { buildCostApp, DEFAULT_ALERT_DAYS, OPERATOR, type CostsView } from "./helpers/costApp.js";
import { createHouse, type TestHouse } from "./helpers/tenancy.js";

/**
 * L'abbonamento (UGOMKT-7): una configurazione amministrativa, non la prova di un pagamento, e solo
 * dell'operatore. Su un Postgres vero: i vincoli sono quelli del database, non quelli di un mock.
 */

let pg: StartedPostgreSqlContainer;
let db: DbClient;
let app: FastifyInstance;
let a: TestHouse;
let b: TestHouse;
let ownerA: string;
let ownerB: string;

const call = (method: "GET" | "PUT" | "PATCH" | "POST", url: string, token: string, payload?: unknown) =>
  app.inject({
    method,
    url,
    headers: { authorization: `Bearer ${token}` },
    ...(payload !== undefined && { payload: payload as object }),
  });
const view = async (house: TestHouse, token = OPERATOR): Promise<CostsView> =>
  (await call("GET", `/v1/costs?account=${house.id}`, token)).json<CostsView>();
const rowOf = async (house: TestHouse) =>
  (await db.select().from(accounts).where(eq(accounts.id, house.id)))[0];

beforeAll(async () => {
  const postgres = await startPostgres();
  pg = postgres.container;
  await runMigrations(postgres.url);
  db = createDbClient(postgres.url);
  a = await createHouse(db, "casa-abbonamento-a");
  b = await createHouse(db, "casa-abbonamento-b");
  ownerA = (await issueToken(db, { accountId: a.id, role: "owner", label: "owner a" })).token;
  ownerB = (await issueToken(db, { accountId: b.id, role: "owner", label: "owner b" })).token;
  app = buildCostApp(db);
}, 240_000);

afterAll(async () => {
  await app.close();
  await db.$client.end();
  await pg.stop();
});

describe("una casa che non ha mai avuto una configurazione", () => {
  it("vale i default: nessun abbonamento, nessun budget, avvisi accesi a tutti, soglia 3", async () => {
    const report = await view(b);
    expect(report.subscription).toMatchObject({ status: "none", plan: null });
    expect(report.budget).toMatchObject({ state: "none", monthlyBudgetUsd: null, alert: false });
    expect(report.warning).toEqual({ enabled: true, scope: "all_installations", days: DEFAULT_ALERT_DAYS, applies: true });
    // i campi di prima ci sono ancora, con la forma di prima
    expect(report).toHaveProperty("months");
    expect(report).toHaveProperty("caps");
    expect(report.dailyCapUsd).toBe(0.5);
  });

  it("nel database: stato `none` e il resto non deciso (null)", async () => {
    expect(await rowOf(b)).toMatchObject({
      subscriptionStatus: "none",
      subscriptionPlan: null,
      monthlyBudgetUsd: null,
      warningEnabled: null,
      warningScope: null,
      warningDays: null,
    });
  });

  it("a chi non è operatore il margine non arriva: la risposta lo dice, senza una cifra", async () => {
    const { pricing } = await view(b);
    expect(pricing.configured).toBe(false);
    expect(pricing.note).toContain("operatore");
    expect(JSON.stringify(await view(b))).not.toMatch(/margin(e|Usd|Eur)"?\s*:\s*[\d-]/);
  });
});

describe("PUT /v1/account/subscription — solo l'operatore", () => {
  it("accetta tutti e cinque gli stati, con un piano libero, e li rilegge", async () => {
    // ADR-135: il piano si sceglie dal listino, quindi prima si crea (i prezzi sono di PROVA)
    for (const status of SUBSCRIPTION_STATUSES) {
      await call("PUT", `/v1/plans/piano-${status}`, OPERATOR, { label: `Piano ${status}`, monthlyPriceEur: 10 });
    }
    for (const status of SUBSCRIPTION_STATUSES) {
      const response = await call("PUT", `/v1/account/subscription?account=${a.id}`, OPERATOR, {
        status,
        plan: `piano-${status}`,
      });
      expect(response.statusCode).toBe(200);
      expect(response.json<{ note: string }>().note).toContain("non è la prova di un pagamento");
      expect((await view(a)).subscription).toMatchObject({ status, plan: `piano-${status}` });
    }
  });

  it("uno stato inventato è un 400, e il database stesso lo rifiuta", async () => {
    expect((await call("PUT", `/v1/account/subscription?account=${a.id}`, OPERATOR, { status: "pagato" })).statusCode).toBe(400);
    await expect(db.update(accounts).set({ subscriptionStatus: "pagato" }).where(eq(accounts.id, a.id))).rejects.toThrow();
  });

  it("il proprietario della casa NON può cambiarlo: 403, e lo stato non si muove", async () => {
    await call("PUT", `/v1/account/subscription?account=${b.id}`, OPERATOR, { status: "trial" });
    const attempt = await call("PUT", `/v1/account/subscription?account=${b.id}`, ownerB, { status: "active" });
    expect(attempt.statusCode).toBe(403);
    expect((await rowOf(b))?.subscriptionStatus).toBe("trial");
  });

  it("nemmeno passando dal PATCH della casa: lo stato lì è un 400, non un campo ignorato in silenzio", async () => {
    const attempt = await call("PATCH", "/v1/account", ownerB, { subscriptionStatus: "active" });
    expect(attempt.statusCode).toBe(400);
    expect((await rowOf(b))?.subscriptionStatus).toBe("trial");
  });

  it("senza token è un 401; con due case e senza `?account=` l'operatore riceve «Which house?»", async () => {
    const anonymous = await app.inject({ method: "PUT", url: `/v1/account/subscription?account=${a.id}`, payload: { status: "active" } });
    expect(anonymous.statusCode).toBe(401);
    const vague = await call("PUT", "/v1/account/subscription", OPERATOR, { status: "active" });
    expect(vague.statusCode).toBe(400);
    expect(vague.json<{ title: string }>().title).toBe("Which house?");
  });

  it("un owner non tocca la casa accanto, nemmeno nominandola", async () => {
    const before = (await rowOf(a))?.subscriptionStatus;
    const attempt = await call("PUT", `/v1/account/subscription?account=${a.id}`, ownerB, { status: "cancelled" });
    expect(attempt.statusCode).toBe(403);
    const patch = await call("PATCH", `/v1/account?account=${a.id}`, ownerB, { monthlyBudgetUsd: 1 });
    expect(patch.statusCode).not.toBe(200);
    expect((await rowOf(a))?.subscriptionStatus).toBe(before);
    expect((await rowOf(a))?.monthlyBudgetUsd).toBeNull();
  });

  it("solo l'operatore vede il selettore (`canEdit`); il proprietario no", async () => {
    expect((await view(a)).subscription.canEdit).toBe(true);
    expect((await view(a, ownerA)).subscription.canEdit).toBe(false);
  });

  it("isolamento: cambiare una casa non cambia l'altra, né compare nel suo resoconto", async () => {
    await call("PUT", "/v1/plans/solo-a", OPERATOR, { label: "Solo A", monthlyPriceEur: 10 });
    await call("PUT", `/v1/account/subscription?account=${a.id}`, OPERATOR, { status: "active", plan: "solo-a" });
    expect((await rowOf(b))?.subscriptionPlan).not.toBe("solo-a");
    expect(JSON.stringify(await view(b))).not.toContain("solo-a");
  });
});

describe("il contratto del pannello: le chiamate dei controlli nuovi arrivano alla casa giusta", () => {
  /**
   * Non si legge il codice del pannello, lo si ESEGUE: `forWho` è quella vera, estratta dallo script
   * servito. Con due case l'operatore riceve «Which house?» se la casa non viaggia come `account=`;
   * `casa=` il server non lo legge (era il difetto di STATE «casa= contro account=», PR #128), e qui non
   * deve mai essere l'unica cosa che identifica la casa.
   */
  const forWho = (): ((path: string) => string) => {
    const source = [/const withParam = [\s\S]*?;\n/, /const forWho = .*;\n/].map((rx) => rx.exec(ADMIN_SCRIPT)?.[0] ?? "");
    expect(source.every((part) => part !== ""), "withParam/forWho sono state spostate o rinominate").toBe(true);
    const context = createContext({ WHO: "", ACCOUNT: b.id });
    return new Script(`${source.join("")}; forWho`).runInContext(context) as (path: string) => string;
  };

  it("il budget, gli avvisi e lo stato passano da forWho e arrivano alla casa scelta (200)", async () => {
    const through = forWho();
    const costs = await app.inject({ method: "GET", url: through("/v1/costs?months=6"), headers: { authorization: `Bearer ${OPERATOR}` } });
    expect(costs.statusCode).toBe(200);
    const saved = await call("PATCH", through("/v1/account"), OPERATOR, { monthlyBudgetUsd: 7, warningDays: 4 });
    expect(saved.statusCode).toBe(200);
    expect((await rowOf(b))?.monthlyBudgetUsd).toBe("7.0000");
    const status = await call("PUT", through("/v1/account/subscription"), OPERATOR, { status: "active", plan: null });
    expect(status.statusCode).toBe(200);
    // e non è finita sull'altra casa
    expect((await rowOf(a))?.monthlyBudgetUsd).toBeNull();
  });

  it("con `casa=` al posto di `account=` l'operatore con due case riceve 400: il difetto non rientra", async () => {
    const wrong = await call("GET", `/v1/costs?months=6&casa=${b.id}`, OPERATOR);
    expect(wrong.statusCode).toBe(400);
  });
});

describe("i vincoli del database sulle impostazioni degli avvisi", () => {
  it("rifiutano un ambito sconosciuto, una soglia fuori da 1..31 e un budget negativo", async () => {
    const set = (values: Partial<typeof accounts.$inferInsert>) => db.update(accounts).set(values).where(eq(accounts.id, b.id));
    await expect(set({ warningScope: "tutti" })).rejects.toThrow();
    await expect(set({ warningDays: 0 })).rejects.toThrow();
    await expect(set({ warningDays: 32 })).rejects.toThrow();
    await expect(set({ monthlyBudgetUsd: "-1.0000" })).rejects.toThrow();
  });
});
