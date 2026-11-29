import { type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import {
  accessTokens,
  auditLog,
  createDbClient,
  type DbClient,
  entryLinks,
  PRIME_ACCOUNT_ID,
  runMigrations,
} from "@ugo/db";
import { startPostgres } from "@ugo/factories";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildServer } from "../../src/server.js";
import { ENTRY_LINK_TTL_MS } from "../../src/services/entryLink.js";
import { issueToken } from "../../src/services/tenantAuth.js";

/**
 * ADR-133: il link d'ingresso monouso per chi riceve la creatura, sul giro
 * vero — Postgres reale, server reale, richieste HTTP vere (inject).
 *
 * La prova che conta di più è la terza: aprire il link NON lo consuma. Un link
 * che entra con un GET viene bruciato dalle anteprime dei messaggi prima che la
 * persona lo tocchi, e a lei resterebbe un «scaduto» su una cosa mai usata.
 */

const OPERATOR = "operator-secret-for-tests";
const PUBLIC_URL = "https://ugo.omeganodes.ai";

let pg: StartedPostgreSqlContainer;
let db: DbClient;
let app: FastifyInstance;
let ownerToken: string;

/** Ogni test bussa da un IP suo: il limite per IP non deve legare i test fra loro. */
let ipCounter = 100;
const nextIp = (): string => `198.51.100.${String((ipCounter += 1))}`;

beforeAll(async () => {
  const postgres = await startPostgres();
  pg = postgres.container;
  await runMigrations(postgres.url);
  db = createDbClient(postgres.url);
  app = buildServer({
    db,
    mqtt: { url: "mqtt://127.0.0.1:1" },
    logger: false,
    web: { publicUrl: PUBLIC_URL, trustProxy: 1, appleAppIds: ["8UH44UM49Z.ai.omeganodes.ugo"] },
    features: {
      chat: undefined as never,
      psyche: undefined as never,
      stats: { dailyBudgetUsd: 0.5, timezone: "Europe/Rome" },
      internalToken: OPERATOR,
    },
  });
  ownerToken = (await issueToken(db, { accountId: PRIME_ACCOUNT_ID, role: "owner", label: "pannello" })).token;
});

afterAll(async () => {
  await app.close();
  await db.$client.end();
  await pg.stop();
});

beforeEach(async () => {
  await db.delete(entryLinks);
  // le chiavi dei dispositivi entrati nei test precedenti: ogni prova conta le sue
  await db.delete(accessTokens).where(eq(accessTokens.role, "member"));
});

async function issue(token: string = ownerToken): Promise<{ url: string; secret: string; expiresAt: string }> {
  const response = await app.inject({
    method: "POST",
    url: "/v1/entry-links",
    headers: { authorization: `Bearer ${token}` },
    payload: {},
  });
  expect(response.statusCode).toBe(201);
  const body = response.json<{ url: string; expiresAt: string }>();
  expect(body.url.startsWith(`${PUBLIC_URL}/enter/`)).toBe(true);
  return { ...body, secret: body.url.slice(`${PUBLIC_URL}/enter/`.length) };
}

const redeem = (secret: string, ip: string = nextIp()) =>
  app.inject({
    method: "POST",
    url: "/v1/entry-links/redeem",
    headers: { "x-forwarded-for": ip },
    payload: { secret, deviceLabel: "iPhone di prova" },
  });

describe("il link d'ingresso (ADR-133)", () => {
  it("lo emette chi amministra, e nel database c'è solo l'hash", async () => {
    const link = await issue();
    const rows = await db.select().from(entryLinks);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.tokenHash).not.toContain(link.secret);
    expect(rows[0]?.usedAt).toBeNull();
    // 24 ore, non i dieci minuti di un codice
    const ttl = new Date(link.expiresAt).getTime() - Date.now();
    expect(ttl).toBeGreaterThan(ENTRY_LINK_TTL_MS - 60_000);
    expect(ttl).toBeLessThanOrEqual(ENTRY_LINK_TTL_MS);
  });

  it("non lo emette un membro, né chi non ha chiave", async () => {
    const member = (await issueToken(db, { accountId: PRIME_ACCOUNT_ID, role: "member", label: "membro" })).token;
    const asMember = await app.inject({
      method: "POST",
      url: "/v1/entry-links",
      headers: { authorization: `Bearer ${member}` },
      payload: {},
    });
    expect(asMember.statusCode).toBe(403);
    const naked = await app.inject({ method: "POST", url: "/v1/entry-links", payload: {} });
    expect(naked.statusCode).toBe(401);
    expect(await db.select().from(entryLinks)).toHaveLength(0);
  });

  it("aprirlo NON lo consuma: porta il segreto al muso, che chiede un tocco", async () => {
    const link = await issue();
    const opened = await app.inject({
      method: "GET",
      url: `/enter/${link.secret}`,
      headers: { "x-forwarded-for": nextIp() },
    });
    expect(opened.statusCode).toBe(302);
    expect(opened.headers.location).toBe(`/?enter=${link.secret}`);
    // né il GET né il redirect hanno bruciato niente: due anteprime e un tocco, e il tocco entra
    await app.inject({ method: "GET", url: `/enter/${link.secret}`, headers: { "x-forwarded-for": nextIp() } });
    const [row] = await db.select().from(entryLinks);
    expect(row?.usedAt).toBeNull();
    expect((await redeem(link.secret)).statusCode).toBe(201);
  });

  it("il tocco dà una chiave member che apre /v1, e il link si brucia", async () => {
    const link = await issue();
    const touched = await redeem(link.secret);
    expect(touched.statusCode).toBe(201);
    const { token } = touched.json<{ token: string }>();

    const inside = await app.inject({ method: "GET", url: "/v1/stats", headers: { authorization: `Bearer ${token}` } });
    expect(inside.statusCode).not.toBe(401);

    // mai l'autorità del titolare: non può emettere un altro link
    const asNewcomer = await app.inject({
      method: "POST",
      url: "/v1/entry-links",
      headers: { authorization: `Bearer ${token}` },
      payload: {},
    });
    expect(asNewcomer.statusCode).toBe(403);

    expect((await redeem(link.secret)).statusCode).toBe(401);

    const [row] = await db.select().from(entryLinks);
    expect(row?.usedAt).not.toBeNull();
    const [key] = await db.select().from(accessTokens).where(eq(accessTokens.id, row?.tokenId ?? ""));
    expect(key?.role).toBe("member");
    expect(key?.label).toBe("dispositivo: iPhone di prova (link d'ingresso)");
  });

  it("dieci tocchi insieme: entra uno solo", async () => {
    const link = await issue();
    const attempts = await Promise.all(Array.from({ length: 10 }, () => redeem(link.secret)));
    const statuses = attempts.map((response) => response.statusCode).sort();
    expect(statuses.filter((status) => status === 201)).toHaveLength(1);
    expect(statuses.filter((status) => status === 401)).toHaveLength(9);
    expect(await db.select().from(accessTokens).where(eq(accessTokens.role, "member"))).toHaveLength(1);
  });

  it("scaduto, sconosciuto e già usato rispondono tutti allo stesso modo", async () => {
    const expired = await issue();
    await db.update(entryLinks).set({ expiresAt: new Date(Date.now() - 1000) });
    const used = await issue();
    await redeem(used.secret);

    const answers = await Promise.all(
      [expired.secret, used.secret, "A".repeat(43), "troppo-corto"].map((secret) => redeem(secret)),
    );
    expect(answers.map((response) => response.statusCode)).toEqual([401, 401, 401, 401]);
    expect(new Set(answers.map((response) => response.body)).size).toBe(1);
  });

  it("revocata la chiave dal pannello, il dispositivo non entra più", async () => {
    const link = await issue();
    const { token } = (await redeem(link.secret)).json<{ token: string }>();
    const [row] = await db.select().from(entryLinks);
    const revoked = await app.inject({
      method: "DELETE",
      url: `/v1/tokens/${row?.tokenId ?? ""}`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(revoked.statusCode).toBeLessThan(300);
    const after = await app.inject({ method: "GET", url: "/v1/stats", headers: { authorization: `Bearer ${token}` } });
    expect(after.statusCode).toBe(401);
  });

  it("chi indovina si stanca: il sesto tentativo dallo stesso IP è un 429", async () => {
    const ip = nextIp();
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      statuses.push((await redeem("B".repeat(43), ip)).statusCode);
    }
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });

  it("lascia nel giornale chi ha emesso e chi è entrato, mai il segreto", async () => {
    await db.delete(auditLog);
    const link = await issue();
    await redeem(link.secret);
    const rows = await db.select().from(auditLog);
    const verbs = rows.map((row) => row.verb);
    expect(verbs).toContain("entry_link_issued");
    expect(verbs).toContain("entry_link_redeemed");
    expect(JSON.stringify(rows)).not.toContain(link.secret);
  });
});
