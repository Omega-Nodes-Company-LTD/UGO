import { randomBytes } from "node:crypto";
import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import {
  createDbClient,
  customerChunks,
  customerDocuments,
  customerGosini,
  customerMessages,
  customerQuestionEvents,
  customers,
  monthlyReports,
  runMigrations,
  tickets,
  type DbClient,
} from "@ugo/db";
import { openRouterKey, REFUSED_MODEL, startPostgres } from "@ugo/factories";
import { LlmClient, searchCustomerChunksByVector } from "@ugo/memory";
import { EMBEDDING_DIMENSIONS, encryptText } from "@ugo/shared";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generateCustomerReport } from "../../src/services/reception/monthlyReports.js";
import { HANDOFF_REPLY, SENSITIVE_REPLY } from "../../src/services/reception/approvedAnswer.js";
import { issueCustomerToken } from "../../src/services/reception/customerAuth.js";
import { CustomerQuota } from "../../src/services/reception/customerQuota.js";
import { issueToken } from "../../src/services/tenantAuth.js";
import { buildServer } from "../../src/server.js";
import { createHouse, type TestHouse } from "./helpers/tenancy.js";

/**
 * «Modalità impresa» (UGOMKT-23, ADR-143) su database vero.
 *
 * Il recupero si prova con vettori sintetici scritti direttamente (nessun fornitore di embedding: la ricerca per
 * vettore è la parte che decide cosa può rispondere). I rami che NON arrivano al modello (guardia sanitaria, nessun
 * documento approvato) si provano col server vero; il ramo «risposta con fonte» chiede un modello vero e sta nel test
 * di CI. Il tripwire è lo stesso di `piggybank.integration.test.ts`: `REFUSED_MODEL` è rifiutato da OpenRouter vero, quindi
 * «risposta pulita senza eccezioni» È l'asserzione che il provider non è stato sfiorato.
 */

const RECEPTION_TOKEN = "reception-test";
const dataKey = randomBytes(32);
const unit = (hot: number): number[] => Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => (i === hot ? 1 : 0));

let pg: StartedPostgreSqlContainer;
let db: DbClient;
let app: FastifyInstance;
let house: TestHouse;
let ownerToken = "";
let acme: { id: string; token: string };
let beta: { id: string; token: string };

async function addCustomer(slug: string): Promise<{ id: string; token: string }> {
  const [row] = await db.insert(customers).values({ accountId: house.id, name: slug, slug }).returning({ id: customers.id });
  if (row === undefined) throw new Error("customer not created");
  await db.insert(customerGosini).values({ accountId: house.id, customerId: row.id, gosinoId: house.gosinoId });
  const issued = await issueCustomerToken(db, { accountId: house.id, customerId: row.id, label: slug });
  return { id: row.id, token: issued.token };
}

async function addDocument(customerId: string, name: string, approved: boolean): Promise<string> {
  const [row] = await db
    .insert(customerDocuments)
    .values({
      accountId: house.id,
      customerId,
      s3Key: `k/${name}`,
      filename: encryptText(name, dataKey),
      mime: "text/plain",
      status: "ok",
      ...(approved && { approvedAt: new Date() }),
    })
    .returning({ id: customerDocuments.id });
  if (row === undefined) throw new Error("document not created");
  return row.id;
}

async function addChunk(customerId: string, sourceType: "document" | "repo" | "email", sourceId: string, text: string, hot = 0) {
  await db.insert(customerChunks).values({
    accountId: house.id,
    customerId,
    sourceType,
    sourceId,
    ref: `ref-${text.slice(0, 8)}`,
    text: encryptText(text, dataKey),
    embedding: unit(hot),
  });
}

const search = (customerId: string, options: Parameters<typeof searchCustomerChunksByVector>[5] = {}) =>
  searchCustomerChunksByVector(db, unit(0), 10, customerId, house.id, options);

const reception = (customer: { token: string }, text: string) =>
  app.inject({
    method: "POST",
    url: "/v1/reception/chat",
    headers: { authorization: `Bearer ${RECEPTION_TOKEN}`, "x-reception-customer": customer.token },
    payload: { gosinoId: house.gosinoId, text },
  });

const asOwner = { authorization: "" };

beforeAll(async () => {
  const started = await startPostgres();
  pg = started.container;
  await runMigrations(started.url);
  db = createDbClient(started.url);
  house = await createHouse(db, "casa-impresa");
  ownerToken = (await issueToken(db, { accountId: house.id, role: "owner", label: "t" })).token;
  asOwner.authorization = `Bearer ${ownerToken}`;
  acme = await addCustomer("acme");
  beta = await addCustomer("beta");

  const llmFor = (accountId: string, gosinoId: string): LlmClient =>
    new LlmClient({ db, apiKey: openRouterKey(), model: REFUSED_MODEL, dailyBudgetUsd: 10, accountId, gosinoId, timezone: "Europe/Rome" });

  app = buildServer({
    db,
    mqtt: { url: "mqtt://127.0.0.1:1" },
    logger: false,
    features: {
      chat: undefined as never,
      psyche: undefined as never,
      customers: { dataKey },
      internalToken: "internal",
      reception: {
        token: RECEPTION_TOKEN,
        dataKey,
        weeklyRewards: 2,
        quota: new CustomerQuota(db, { hourlyMessages: 100, dailyBudgetUsd: 5, timezone: "Europe/Rome" }),
        llmFor,
      },
    },
  });
  await app.ready();
}, 240_000);

afterAll(async () => {
  await app.close();
  await db.$client.end();
  await pg.stop();
});

describe("il recupero ristretto ai documenti approvati", () => {
  it("in modalità impresa risponde solo un documento approvato; repo, email e documenti non approvati no", async () => {
    const approved = await addDocument(acme.id, "listino.pdf", true);
    const pending = await addDocument(acme.id, "bozza.pdf", false);
    await addChunk(acme.id, "document", approved, "approvato: il reso è gratuito");
    await addChunk(acme.id, "document", pending, "non approvato: bozza interna");
    await addChunk(acme.id, "repo", crypto.randomUUID(), "codice del repo");
    await addChunk(acme.id, "email", crypto.randomUUID(), "una mail del cliente");

    const open = await search(acme.id);
    expect(open).toHaveLength(4);
    const only = await search(acme.id, { onlyApproved: true });
    expect(only).toHaveLength(1);
    expect(only[0]?.sourceId).toBe(approved);
    expect(only[0]?.sourceType).toBe("document");
  });

  it("i chunk di un altro cliente della stessa casa non rispondono, nemmeno se approvati", async () => {
    const theirs = await addDocument(beta.id, "beta.pdf", true);
    await addChunk(beta.id, "document", theirs, "segreto di beta");
    const only = await search(acme.id, { onlyApproved: true });
    expect(only.map((chunk) => chunk.sourceId)).not.toContain(theirs);
  });

  it("una soglia di somiglianza più stretta lascia fuori il frammento debole", async () => {
    const doc = await addDocument(acme.id, "debole.pdf", true);
    await addChunk(acme.id, "document", doc, "ortogonale alla domanda", 5); // coseno 0 con la domanda
    expect((await search(acme.id, { onlyApproved: true })).map((c) => c.sourceId)).not.toContain(doc);
    expect((await search(acme.id, { onlyApproved: true, minSimilarity: 0.9 })).length).toBe(1);
  });
});

describe("approvare e revocare dal pannello", () => {
  it("approvare alza knowledge_epoch (la cache non serve ciò che nasceva prima) e revocare toglie la fonte", async () => {
    const doc = await addDocument(beta.id, "contratto.pdf", false);
    await addChunk(beta.id, "document", doc, "clausola di recesso", 0);
    const epoch = async () => (await db.select({ e: customers.knowledgeEpoch }).from(customers).where(eq(customers.id, beta.id)))[0]?.e ?? -1;
    const before = await epoch();

    const approve = await app.inject({
      method: "PUT",
      url: `/v1/customers/${beta.id}/documents/${doc}/approval`,
      headers: asOwner,
      payload: { approved: true },
    });
    expect(approve.statusCode).toBe(200);
    expect(await epoch()).toBe(before + 1);
    expect((await search(beta.id, { onlyApproved: true })).map((c) => c.sourceId)).toContain(doc);

    const revoke = await app.inject({
      method: "PUT",
      url: `/v1/customers/${beta.id}/documents/${doc}/approval`,
      headers: asOwner,
      payload: { approved: false },
    });
    expect(revoke.statusCode).toBe(200);
    expect(await epoch()).toBe(before + 2);
    expect((await search(beta.id, { onlyApproved: true })).map((c) => c.sourceId)).not.toContain(doc);
  });

  it("un documento di un altro cliente non si approva dall'URL di questo (404) e un valore sbagliato è un 400", async () => {
    const [theirs] = await db.select({ id: customerDocuments.id }).from(customerDocuments).where(eq(customerDocuments.customerId, acme.id)).limit(1);
    const wrong = await app.inject({
      method: "PUT",
      url: `/v1/customers/${beta.id}/documents/${theirs?.id ?? ""}/approval`,
      headers: asOwner,
      payload: { approved: true },
    });
    expect(wrong.statusCode).toBe(404);
    const bad = await app.inject({
      method: "PUT",
      url: `/v1/customers/${beta.id}/answer-mode`,
      headers: asOwner,
      payload: { mode: "tutto" },
    });
    expect(bad.statusCode).toBe(400);
  });

  it("senza il gettone dell'amministratore non si approva niente", async () => {
    const response = await app.inject({
      method: "PUT",
      url: `/v1/customers/${acme.id}/answer-mode`,
      payload: { mode: "approved_only" },
    });
    expect([401, 403]).toContain(response.statusCode);
  });
});

describe("la chat in modalità impresa, senza arrivare al modello", () => {
  it("la guardia sanitaria ferma prima di tutto: nessun fornitore, nessun testo salvato, solo il conto", async () => {
    const set = await app.inject({ method: "PUT", url: `/v1/customers/${acme.id}/answer-mode`, headers: asOwner, payload: { mode: "approved_only" } });
    expect(set.statusCode).toBe(200);

    const response = await reception(acme, "Mi hanno dato una terapia dopo la diagnosi, cosa devo fare?");
    expect(response.statusCode).toBe(200);
    expect(response.json<{ reply: string; degraded: boolean }>()).toMatchObject({ reply: SENSITIVE_REPLY, degraded: false });

    // nessun testo della domanda in nessuna tabella dei messaggi
    const messages = await db.select({ id: customerMessages.id }).from(customerMessages).where(eq(customerMessages.customerId, acme.id));
    expect(messages).toHaveLength(0);
    const events = await db.select({ outcome: customerQuestionEvents.outcome }).from(customerQuestionEvents).where(eq(customerQuestionEvents.customerId, acme.id));
    expect(events).toEqual([{ outcome: "blocked-sensitive" }]);
  });

  it("anche un ticket esplicito col testo sanitario si ferma: un titolo di ticket è un testo salvato", async () => {
    const response = await reception(acme, "apri un ticket: devo cambiare la terapia");
    expect(response.json<{ reply: string }>().reply).toBe(SENSITIVE_REPLY);
    const created = await db.select({ id: tickets.id }).from(tickets).where(eq(tickets.customerId, acme.id));
    expect(created).toHaveLength(0);
  });

  it("senza nessun documento che risponda passa a una persona: zero chiamate al modello (nessuna eccezione, nessun costo)", async () => {
    // beta ha un documento approvato ma NON è in modalità impresa; acme non ha embedder → nessun blocco possibile
    const response = await reception(acme, "Quanto costa la spedizione?");
    expect(response.statusCode).toBe(200);
    expect(response.json<{ reply: string; degraded: boolean; costUsd?: number }>()).toMatchObject({ reply: HANDOFF_REPLY, degraded: false });
    const events = await db.select({ outcome: customerQuestionEvents.outcome }).from(customerQuestionEvents).where(eq(customerQuestionEvents.customerId, acme.id));
    expect(events.map((event) => event.outcome).sort()).toEqual(["blocked-sensitive", "blocked-sensitive", "handed-to-person"]);
  });
});

describe("il resoconto mensile", () => {
  it("conta gli esiti del mese, una risposta seguita da un ticket NON è chiusa da sola, e non porta testo né id di persone", async () => {
    const [c] = await db.insert(customers).values({ accountId: house.id, name: "gamma", slug: "gamma", answerMode: "approved_only" }).returning({ id: customers.id });
    if (c === undefined) throw new Error("no customer");
    const at = (iso: string) => new Date(iso);
    await db.insert(customerQuestionEvents).values([
      { accountId: house.id, customerId: c.id, month: "2026-11", outcome: "answered", at: at("2026-11-03T10:00:00Z") },
      { accountId: house.id, customerId: c.id, month: "2026-11", outcome: "answered", at: at("2026-11-10T10:00:00Z") },
      { accountId: house.id, customerId: c.id, month: "2026-11", outcome: "handed-to-person", at: at("2026-11-11T10:00:00Z") },
      { accountId: house.id, customerId: c.id, month: "2026-11", outcome: "blocked-sensitive", at: at("2026-11-12T10:00:00Z") },
      { accountId: house.id, customerId: c.id, month: "2026-10", outcome: "answered", at: at("2026-10-30T10:00:00Z") },
    ]);
    // un ticket entro tre giorni dalla seconda risposta
    await db.insert(tickets).values({ accountId: house.id, customerId: c.id, gosinoId: house.gosinoId, title: encryptText("t", dataKey), body: encryptText("b", dataKey), status: "open", createdAt: at("2026-11-11T09:00:00Z") });

    const report = await generateCustomerReport(db, house.id, c.id, "2026-11");
    expect(report).toMatchObject({ received: 4, closedAlone: 1, answeredThenTicket: 1, handedToPerson: 1, blockedSensitive: 1, closedAloneRate: 0.25 });

    // rigenerare è idempotente: una riga sola per cliente e mese
    await generateCustomerReport(db, house.id, c.id, "2026-11");
    const rows = await db.select().from(monthlyReports).where(and(eq(monthlyReports.customerId, c.id), eq(monthlyReports.month, "2026-11")));
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0] ?? {}).sort()).toEqual(
      ["accountId", "answeredThenTicket", "blockedSensitive", "closedAlone", "customerId", "generatedAt", "handedToPerson", "id", "month", "received"].sort(),
    );

    const viaRoute = await app.inject({ method: "GET", url: `/v1/customers/${c.id}/reports`, headers: asOwner });
    expect(viaRoute.statusCode).toBe(200);
    expect(viaRoute.json<{ reports: { month: string; closedAlone: number }[] }>().reports[0]).toMatchObject({ month: "2026-11", closedAlone: 1 });
  });

  it("il cliente vede solo i SUOI resoconti, dalla reception: quelli di un altro cliente della stessa casa non escono", async () => {
    await db.insert(customerQuestionEvents).values({ accountId: house.id, customerId: acme.id, month: "2026-11", outcome: "answered", at: new Date("2026-11-05T10:00:00Z") });
    await db.insert(customerQuestionEvents).values({ accountId: house.id, customerId: beta.id, month: "2026-11", outcome: "handed-to-person", at: new Date("2026-11-05T10:00:00Z") });
    await generateCustomerReport(db, house.id, acme.id, "2026-11");
    await generateCustomerReport(db, house.id, beta.id, "2026-11");

    const headers = (customer: { token: string }) => ({ authorization: `Bearer ${RECEPTION_TOKEN}`, "x-reception-customer": customer.token });
    const mine = await app.inject({ method: "GET", url: "/v1/reception/reports", headers: headers(acme) });
    expect(mine.statusCode).toBe(200);
    const reports = mine.json<{ reports: { month: string; closedAlone: number; handedToPerson: number }[] }>().reports;
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ month: "2026-11", closedAlone: 1, handedToPerson: 0 });
    expect(mine.body).not.toContain(beta.id);

    const noToken = await app.inject({ method: "GET", url: "/v1/reception/reports", headers: { authorization: `Bearer ${RECEPTION_TOKEN}` } });
    expect(noToken.statusCode).toBe(401);
  });
});
