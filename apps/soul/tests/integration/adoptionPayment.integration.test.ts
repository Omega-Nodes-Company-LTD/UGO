import { randomBytes } from "node:crypto";
import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { adoptions, auditLog, createDbClient, type DbClient, gosini, runMigrations } from "@ugo/db";
import { startPostgres } from "@ugo/factories";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAccount, createAccountWithFounder } from "../../src/services/accountService.js";
import { buildServer } from "../../src/server.js";

/**
 * Il pagamento di un'adozione dall'incassatore (ADR-138), contro un Postgres vero
 * e il server vero: nessun mock. Gli importi sono valori di PROVA.
 *
 * La porta è quella di ADR-084 (`POST /v1/adozioni/:id/pagamento`): qui si prova
 * che si possa bussare in due modi, che il secondo non apra nient'altro, e che
 * lo stesso incasso non paghi due volte.
 */

const MASTER_KEY = randomBytes(32);
const DATA_KEY = randomBytes(32);
const COLLECTOR = "c".repeat(48);
const PRICE = 15000;

let pg: StartedPostgreSqlContainer;
let db: DbClient;
let app: FastifyInstance;
let bare: FastifyInstance;
let kennelToken: string;
let kennelId: string;

const send = (server: FastifyInstance, url: string, body: unknown, token?: string) =>
  server.inject({
    method: "POST",
    url,
    headers: {
      "content-type": "application/json",
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
    },
    payload: JSON.stringify(body),
  });
const post = (url: string, body: unknown, token?: string) => send(app, url, body, token);

const options = (collectorToken?: string) => ({
  db,
  mqtt: { url: "mqtt://127.0.0.1:1" },
  logger: false,
  createHouse: async (tx: DbClient, input: { slug: string; name: string; timezone?: string | undefined }) =>
    createAccount(tx, MASTER_KEY, {
      slug: input.slug,
      name: input.name,
      ...(input.timezone !== undefined && { timezone: input.timezone }),
    }).then((house) => ({
      accountId: house.accountId,
      slug: house.slug,
      persona: house.persona,
      ownerToken: house.ownerToken,
      tokenId: house.tokenId,
    })),
  features: {
    chat: undefined as never,
    psyche: undefined as never,
    internalToken: "operatore",
    ...(collectorToken !== undefined && { collectorToken }),
    gosini: { dataKey: DATA_KEY },
  },
});

let sequence = 0;
/** un cucciolo in vetrina (con o senza prezzo) già prenotato da una casa nuova: restituisce la pratica */
async function booked(priceCents: number | null = PRICE): Promise<string> {
  sequence += 1;
  const [cub] = await db
    .insert(gosini)
    .values({
      accountId: kennelId,
      name: `Cucciolo${String(sequence)}`,
      origin: "nato",
      generation: 1,
      mortalFrom: new Date(),
      lifeJitterDays: 0,
      listedAt: new Date(),
      priceCents,
    })
    .returning({ id: gosini.id });
  if (cub === undefined) throw new Error("no cub");
  const response = await post(`/v1/vetrina/${cub.id}/prenota`, {
    casa: { slug: `famiglia-${String(sequence)}`, nome: `Famiglia ${String(sequence)}` },
  });
  expect(response.statusCode).toBe(201);
  return response.json<{ adozione: string }>().adozione;
}

const rowOf = async (id: string) => {
  const [row] = await db.select().from(adoptions).where(eq(adoptions.id, id));
  if (row === undefined) throw new Error("no adoption");
  return row;
};

const collected = (ref: string, extra: Partial<{ amountCents: number; currency: string }> = {}) => ({
  providerRef: ref,
  amountCents: PRICE,
  currency: "EUR",
  ...extra,
});

beforeAll(async () => {
  const started = await startPostgres();
  pg = started.container;
  await runMigrations(started.url);
  db = createDbClient(started.url);
  const kennel = await createAccountWithFounder(db, MASTER_KEY, {
    slug: "allevamento",
    name: "Allevamento",
    gosinoName: "Zero",
    breeder: true,
  });
  kennelToken = kennel.ownerToken;
  kennelId = kennel.accountId;
  app = buildServer(options(COLLECTOR));
  // lo stesso server, senza il segreto dell'incassatore: la porta resta a mano
  bare = buildServer(options());
  await Promise.all([app.ready(), bare.ready()]);
}, 300_000);

afterAll(async () => {
  await app.close();
  await bare.close();
  await db.$client.end();
  await pg.stop();
});

describe("a mano, come prima (ADR-084)", () => {
  it("l'allevamento segna pagata col riferimento: nessuna regola dell'incassatore si applica", async () => {
    const id = await booked(null); // senza prezzo: a mano si può, e deve
    const response = await post(`/v1/adozioni/${id}/pagamento`, { riferimento: "bonifico 12/8" }, kennelToken);
    expect(response.statusCode).toBe(200);
    expect(await rowOf(id)).toMatchObject({
      status: "pagata",
      paymentRef: "bonifico 12/8",
      paidVia: "manual",
      paymentProviderRef: null,
      amountCents: null,
    });
  });

  it("senza token è 401, e l'id che non è un uuid è 404 (non un errore di Postgres)", async () => {
    expect((await post(`/v1/adozioni/${"0".repeat(8)}-0000-0000-0000-000000000000/pagamento`, { riferimento: "x" })).statusCode).toBe(401);
    const bad = await post("/v1/adozioni/non-un-uuid/pagamento", { riferimento: "x" }, kennelToken);
    expect(bad.statusCode).toBe(404);
  });
});

describe("l'incassatore", () => {
  it("paga con l'importo e il riferimento: pagata, ma NON consegnata (la consegna resta dell'allevamento)", async () => {
    const id = await booked();
    const response = await post(`/v1/adozioni/${id}/pagamento`, collected("pi_prova_001"), COLLECTOR);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "pagata" });
    expect(await rowOf(id)).toMatchObject({
      status: "pagata",
      paidVia: "collector",
      paymentProviderRef: "pi_prova_001",
      paymentRef: "pi_prova_001",
      amountCents: PRICE,
      deliveredAt: null,
    });
  });

  it("lo stesso incasso ripresentato è la stessa risposta (idempotente), e non cambia la riga", async () => {
    const id = await booked();
    await post(`/v1/adozioni/${id}/pagamento`, collected("pi_prova_002"), COLLECTOR);
    const before = await rowOf(id);
    const again = await post(`/v1/adozioni/${id}/pagamento`, collected("pi_prova_002"), COLLECTOR);
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual({ status: "pagata", replayed: true });
    expect((await rowOf(id)).paidAt).toEqual(before.paidAt);
  });

  it("lo stesso incasso non paga una seconda pratica", async () => {
    const first = await booked();
    const second = await booked();
    await post(`/v1/adozioni/${first}/pagamento`, collected("pi_prova_003"), COLLECTOR);
    const response = await post(`/v1/adozioni/${second}/pagamento`, collected("pi_prova_003"), COLLECTOR);
    expect(response.statusCode).toBe(409);
    expect((await rowOf(second)).status).toBe("prenotata");
  });

  it("importo o valuta diversi dal prezzo congelato: 409, e la pratica resta prenotata", async () => {
    const id = await booked();
    for (const wrong of [{ amountCents: PRICE - 1 }, { amountCents: PRICE + 1 }, { currency: "USD" }]) {
      const response = await post(`/v1/adozioni/${id}/pagamento`, collected("pi_prova_004", wrong), COLLECTOR);
      expect(response.statusCode, JSON.stringify(wrong)).toBe(409);
    }
    expect(await rowOf(id)).toMatchObject({ status: "prenotata", paymentProviderRef: null, paidVia: null });
  });

  it("senza prezzo («da concordare») l'incassatore non può: 422, si segna a mano", async () => {
    const id = await booked(null);
    const response = await post(`/v1/adozioni/${id}/pagamento`, collected("pi_prova_005"), COLLECTOR);
    expect(response.statusCode).toBe(422);
    expect((await rowOf(id)).status).toBe("prenotata");
  });

  it("su una pratica annullata il denaro è da rimborsare: 409 che lo dice, e la pratica non si riapre", async () => {
    const id = await booked();
    expect((await post(`/v1/adozioni/${id}/annulla`, {}, kennelToken)).statusCode).toBe(200);
    const response = await post(`/v1/adozioni/${id}/pagamento`, collected("pi_prova_006"), COLLECTOR);
    expect(response.statusCode).toBe(409);
    expect(response.json<{ daRimborsare?: boolean }>().daRimborsare).toBe(true);
    expect((await rowOf(id)).status).toBe("annullata");
  });

  it("una pratica che non esiste è 404", async () => {
    const response = await post(
      "/v1/adozioni/00000000-0000-4000-8000-000000000000/pagamento",
      collected("pi_prova_007"),
      COLLECTOR,
    );
    expect(response.statusCode).toBe(404);
  });

  it("un corpo a metà o con campi in più è 400 (`.strict()`), non un'interpretazione", async () => {
    const id = await booked();
    for (const body of [
      { providerRef: "pi_x" },
      { ...collected("pi_prova_008"), nome: "Marta" },
      { ...collected("pi_prova_008"), amountCents: 150.5 },
      collected("riferimento con spazi e accenti è"),
    ]) {
      const response = await post(`/v1/adozioni/${id}/pagamento`, body, COLLECTOR);
      expect(response.statusCode, JSON.stringify(body)).toBe(400);
    }
    expect((await rowOf(id)).status).toBe("prenotata");
  });
});

describe("il segreto dell'incassatore apre UNA porta", () => {
  it("un segreto sbagliato o assente è 401, e non paga niente", async () => {
    const id = await booked();
    for (const token of ["x".repeat(48), undefined, `${COLLECTOR}x`]) {
      const response = await post(`/v1/adozioni/${id}/pagamento`, collected("pi_prova_009"), token);
      expect(response.statusCode).toBe(401);
    }
    expect((await rowOf(id)).status).toBe("prenotata");
  });

  it("non vale per nessun'altra rotta: consegna, annulla, elenco, e la stessa rotta con un altro verbo", async () => {
    const id = await booked();
    await post(`/v1/adozioni/${id}/pagamento`, collected("pi_prova_010"), COLLECTOR);
    expect((await post(`/v1/adozioni/${id}/consegna`, {}, COLLECTOR)).statusCode).toBe(401);
    expect((await post(`/v1/adozioni/${id}/annulla`, {}, COLLECTOR)).statusCode).toBe(401);
    const list = await app.inject({ method: "GET", url: "/v1/adozioni", headers: { authorization: `Bearer ${COLLECTOR}` } });
    expect(list.statusCode).toBe(401);
    const get = await app.inject({
      method: "GET",
      url: `/v1/adozioni/${id}/pagamento`,
      headers: { authorization: `Bearer ${COLLECTOR}` },
    });
    expect(get.statusCode).toBe(401);
    expect((await rowOf(id)).status).toBe("pagata");
  });

  it("senza il segreto in configurazione l'incassatore non esiste: lo stesso segreto è 401", async () => {
    const id = await booked();
    const response = await send(bare, `/v1/adozioni/${id}/pagamento`, collected("pi_prova_011"), COLLECTOR);
    expect(response.statusCode).toBe(401);
    expect((await rowOf(id)).status).toBe("prenotata");
  });

  it("il token di un allevamento non fa passare un corpo dell'incassatore: il suo corpo è quello a mano", async () => {
    const id = await booked();
    const response = await post(`/v1/adozioni/${id}/pagamento`, collected("pi_prova_012"), kennelToken);
    expect(response.statusCode).toBe(400);
    expect((await rowOf(id)).status).toBe("prenotata");
  });
});

describe("il giornale", () => {
  it("registra l'id della pratica e l'esito: mai l'importo né il riferimento dell'incasso", async () => {
    const id = await booked();
    await post(`/v1/adozioni/${id}/pagamento`, collected("pi_riservato_013"), COLLECTOR);
    await post(`/v1/adozioni/${id}/pagamento`, collected("pi_riservato_013", { amountCents: 1 }), COLLECTOR);
    const rows = await db.select().from(auditLog).where(eq(auditLog.resourceId, id));
    // la prima è il pagamento, la seconda lo stesso incasso con un'altra cifra: rifiutata, e si vede
    expect(rows.map((row) => `${row.verb}:${row.outcome}`).sort()).toEqual(["adoption_paid:denied", "adoption_paid:ok"]);
    for (const row of await db.select().from(auditLog)) {
      for (const value of Object.values(row)) {
        expect(String(value)).not.toContain("pi_riservato_013");
        expect(value).not.toBe(PRICE);
      }
    }
  });
});
