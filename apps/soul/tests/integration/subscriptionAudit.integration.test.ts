import { type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { createDbClient, runMigrations, type DbClient } from "@ugo/db";
import { startPostgres } from "@ugo/factories";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { issueToken } from "../../src/services/tenantAuth.js";
import { buildCostApp } from "./helpers/costApp.js";
import { createHouse, type TestHouse } from "./helpers/tenancy.js";

/**
 * Il giornale di sicurezza sotto `ugo_app` (UGOMKT-7). Una riga attribuita a una casa, scritta FUORI dalla transazione di
 * quella casa, viene scartata in silenzio dal WITH CHECK del giornale: `account_subscription_set` non lasciava nessuna
 * riga. Con la connessione dell'owner (come negli altri test) il difetto non si vede: serve il ruolo vero.
 */

const APP_PASSWORD = "app-pw-audit";
let pg: StartedPostgreSqlContainer;
let owner: DbClient;
let appDb: DbClient;
let app: FastifyInstance;
let house: TestHouse;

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
  house = await createHouse(owner, "casa-audit-abbonamento");
  app = buildCostApp(appDb);
}, 240_000);

afterAll(async () => {
  await app.close();
  await owner.$client.end();
  await appDb.$client.end();
  await pg.stop();
});

describe("account_subscription_set lascia la sua riga nel giornale, anche sotto ugo_app", () => {
  it("con un token operatore vero (quello del segreto condiviso non ha un id di token): la riga c'è e dice quale casa", async () => {
    const token = (await issueToken(owner, { accountId: null, role: "operator", label: "operatore vero" })).token;
    const response = await app.inject({
      method: "PUT",
      url: `/v1/account/subscription?account=${house.id}`,
      headers: { authorization: `Bearer ${token}` },
      payload: { status: "active" },
    });
    expect(response.statusCode).toBe(200);
    const rows = await owner.execute<{ resource_id: string }>(sql`select resource_id from audit_log where verb = 'account_subscription_set'`);
    expect(rows.map((row) => row.resource_id)).toContain(house.id);
  });
});
