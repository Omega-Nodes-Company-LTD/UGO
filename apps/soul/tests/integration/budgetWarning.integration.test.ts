import { type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { accounts, createDbClient, type DbClient, runMigrations } from "@ugo/db";
import { startPostgres } from "@ugo/factories";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { issueToken } from "../../src/services/tenantAuth.js";
import {
  buildCostApp,
  DEFAULT_ALERT_DAYS,
  OPERATOR,
  spendOn,
  todayInHouse,
  type CostsView,
} from "./helpers/costApp.js";
import { createHouse, type TestHouse } from "./helpers/tenancy.js";

/**
 * Budget del mese e avvisi (UGOMKT-7), su un Postgres vero.
 *
 * La casa spende 9 dollari OGGI: una sola riga, quindi la media è 9 al giorno e le stime si leggono
 * a mente (residuo / 9). Il budget si cambia dal PATCH vero, con il token vero del proprietario: è lo
 * stesso cammino del pannello. Il budget mensile avvisa soltanto — il tetto giornaliero (0,50, di
 * processo) è l'unico che ferma, e qui nessuno lo tocca.
 */

let pg: StartedPostgreSqlContainer;
let db: DbClient;
let app: FastifyInstance;
let busy: TestHouse;
let quiet: TestHouse;
let owner: string;
let quietOwner: string;

const patch = (house: TestHouse, token: string, payload: object) =>
  app.inject({ method: "PATCH", url: `/v1/account?account=${house.id}`, headers: { authorization: `Bearer ${token}` }, payload });
const setStatus = (house: TestHouse, status: string) =>
  app.inject({
    method: "PUT",
    url: `/v1/account/subscription?account=${house.id}`,
    headers: { authorization: `Bearer ${OPERATOR}` },
    payload: { status },
  });
const view = async (house: TestHouse): Promise<CostsView> =>
  (await app.inject({ method: "GET", url: `/v1/costs?account=${house.id}`, headers: { authorization: `Bearer ${OPERATOR}` } })).json<CostsView>();

beforeAll(async () => {
  const postgres = await startPostgres();
  pg = postgres.container;
  await runMigrations(postgres.url);
  db = createDbClient(postgres.url);
  busy = await createHouse(db, "casa-avvisi-spesa");
  quiet = await createHouse(db, "casa-avvisi-quiete");
  owner = (await issueToken(db, { accountId: busy.id, role: "owner", label: "owner busy" })).token;
  quietOwner = (await issueToken(db, { accountId: quiet.id, role: "owner", label: "owner quiet" })).token;
  await spendOn(db, busy, todayInHouse(), "9.000000");
  app = buildCostApp(db);
}, 240_000);

afterAll(async () => {
  await app.close();
  await db.$client.end();
  await pg.stop();
});

describe("lo stato del budget del mese", () => {
  it("sano: lontano dall'esaurimento, con una stima e senza avviso", async () => {
    await patch(busy, owner, { monthlyBudgetUsd: 100 });
    const { budget } = await view(busy);
    // restano 91 $, a 9 $ al giorno: 10,1 giorni, oltre la soglia di 3
    expect(budget).toMatchObject({ state: "healthy", spentUsd: 9, remainingUsd: 91, projectedDaysLeft: 10.1, basedOnDays: 1, alert: false });
  });

  it("esaurimento previsto entro la soglia di default (3 giorni): avvisa", async () => {
    await patch(busy, owner, { monthlyBudgetUsd: 30 });
    // restano 21 $ = 2,3 giorni
    expect((await view(busy)).budget).toMatchObject({ state: "projected", projectedDaysLeft: 2.3, alert: true });
  });

  it("la soglia si cambia senza toccare il codice: a 2 giorni quello stesso budget è sano", async () => {
    await patch(busy, owner, { monthlyBudgetUsd: 30, warningDays: 2 });
    const report = await view(busy);
    expect(report.warning.days).toBe(2);
    expect(report.budget).toMatchObject({ state: "healthy", alert: false });
    await patch(busy, owner, { warningDays: null });
    expect((await view(busy)).warning.days).toBe(DEFAULT_ALERT_DAYS);
  });

  it("esaurito, e sforato: il residuo resta negativo e l'avviso c'è", async () => {
    await patch(busy, owner, { monthlyBudgetUsd: 5 });
    expect((await view(busy)).budget).toMatchObject({ state: "exhausted", remainingUsd: -4, projectedDaysLeft: null, alert: true });
  });

  it("senza spesa: sano, nessuna stima inventata", async () => {
    await patch(quiet, quietOwner, { monthlyBudgetUsd: 10 });
    expect((await view(quiet)).budget).toMatchObject({ state: "healthy", spentUsd: 0, remainingUsd: 10, projectedDaysLeft: null, basedOnDays: 0, alert: false });
  });

  it("togliere il budget (null) spegne l'avviso di esaurimento", async () => {
    await patch(busy, owner, { monthlyBudgetUsd: null });
    expect((await view(busy)).budget).toMatchObject({ state: "none", monthlyBudgetUsd: null, alert: false });
  });

  it("il budget mensile non ferma niente: la spesa oltre il budget è stata registrata, e il tetto giornaliero non è cambiato", async () => {
    await patch(busy, owner, { monthlyBudgetUsd: 5 });
    const report = await view(busy);
    expect(report.budget.spentUsd).toBe(9);
    expect(report.dailyCapUsd).toBe(0.5);
  });
});

describe("a chi vale l'avviso", () => {
  // budget sforato + soglia 1: sia l'esaurimento sia il giorno a tetto (9 $ > 0,50 $) sono ben oltre
  const exhausted = () => patch(busy, owner, { monthlyBudgetUsd: 5, warningDays: 1, warningEnabled: true });
  const alerts = async () => {
    const report = await view(busy);
    return { budget: report.budget.alert, cap: report.caps.some((cap) => cap.alert), applies: report.warning.applies };
  };

  it("a tutte le installazioni (default): avvisa anche senza abbonamento", async () => {
    await exhausted();
    await patch(busy, owner, { warningScope: null });
    await setStatus(busy, "none");
    expect(await alerts()).toEqual({ budget: true, cap: true, applies: true });
  });

  it("ristretto agli abbonamenti attivi: ogni stato diverso da `active` NON avvisa", async () => {
    await patch(busy, owner, { warningScope: "active_subscriptions" });
    for (const status of ["none", "trial", "suspended", "cancelled"]) {
      await setStatus(busy, status);
      expect(await alerts(), status).toEqual({ budget: false, cap: false, applies: false });
    }
    await setStatus(busy, "active");
    expect(await alerts()).toEqual({ budget: true, cap: true, applies: true });
  });

  it("spento non avvisa mai, con qualunque ambito e abbonamento; i giorni a tetto restano visibili", async () => {
    await setStatus(busy, "active");
    for (const scope of ["all_installations", "active_subscriptions"]) {
      await patch(busy, owner, { warningScope: scope, warningEnabled: false });
      expect(await alerts(), scope).toEqual({ budget: false, cap: false, applies: false });
    }
    expect((await view(busy)).caps[0]?.cappedDays).toHaveLength(1);
  });

  it("l'abbonamento non si deduce da uso o costo: una casa che spende molto resta `none`", async () => {
    expect((await view(quiet)).subscription.status).toBe("none");
    await spendOn(db, quiet, todayInHouse(), "50.000000");
    expect((await view(quiet)).subscription.status).toBe("none");
  });

  it("il budget è indipendente dall'abbonamento: cambiare l'uno non cambia l'altro", async () => {
    await setStatus(quiet, "suspended");
    expect((await view(quiet)).budget.monthlyBudgetUsd).toBe(10);
    await patch(quiet, quietOwner, { monthlyBudgetUsd: 20 });
    expect((await view(quiet)).subscription.status).toBe("suspended");
  });

  it("isolamento: le impostazioni di una casa non cambiano quelle dell'altra", async () => {
    const row = (await db.select().from(accounts).where(eq(accounts.id, quiet.id)))[0];
    expect(row).toMatchObject({ warningEnabled: null, warningScope: null, warningDays: null });
  });
});
