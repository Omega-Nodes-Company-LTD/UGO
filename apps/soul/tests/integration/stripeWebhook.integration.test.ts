import { createHmac, randomBytes } from "node:crypto";
import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { adoptions, auditLog, createDbClient, type DbClient, gosini, runMigrations } from "@ugo/db";
import { startPostgres } from "@ugo/factories";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAccount, createAccountWithFounder } from "../../src/services/accountService.js";
import { buildServer } from "../../src/server.js";

/**
 * Il webhook di Stripe (ADR-140) contro un Postgres vero e il server vero. La FIRMA è provata davvero (si calcola l'HMAC
 * come documenta Stripe). La forma degli eventi è quella della documentazione e **non è mai stata confrontata con il
 * sandbox di Stripe**: gli eventi qui sotto sono scritti a mano, e il test lo dice. Importi e id sono di PROVA.
 */

const MASTER_KEY = randomBytes(32);
const DATA_KEY = randomBytes(32);
const SECRET = "whsec_prova_non_un_segreto_vero";
const PRICE = 15000;

let pg: StartedPostgreSqlContainer;
let db: DbClient;
let app: FastifyInstance;
let bare: FastifyInstance;
let kennelId: string;

const make = (withSecret: boolean) =>
  buildServer({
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
      ...(withSecret && { stripeWebhookSecret: SECRET }),
      gosini: { dataKey: DATA_KEY },
    },
  });

const sign = (body: string, t = Math.floor(Date.now() / 1000), secret = SECRET): string =>
  `t=${String(t)},v1=${createHmac("sha256", secret).update(`${String(t)}.${body}`).digest("hex")}`;

const post = (server: FastifyInstance, body: string, signature?: string) =>
  server.inject({
    method: "POST",
    url: "/v1/webhooks/stripe",
    headers: { "content-type": "application/json", ...(signature === undefined ? {} : { "stripe-signature": signature }) },
    payload: body,
  });

let sequence = 0;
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
  const response = await app.inject({
    method: "POST",
    url: `/v1/vetrina/${cub.id}/prenota`,
    headers: { "content-type": "application/json" },
    payload: JSON.stringify({ casa: { slug: `famiglia-stripe-${String(sequence)}`, nome: `Famiglia ${String(sequence)}` } }),
  });
  expect(response.statusCode).toBe(201);
  return response.json<{ adozione: string }>().adozione;
}

/** FIXTURE scritta a mano dalla documentazione di Stripe: NON un evento vero */
const event = (adoptionId: string, id: string, over: Record<string, unknown> = {}): string =>
  JSON.stringify({
    id,
    type: "checkout.session.completed",
    data: {
      object: {
        mode: "payment",
        payment_status: "paid",
        client_reference_id: `adoption:${adoptionId}`,
        payment_intent: `pi_prova_${id}`,
        amount_total: PRICE,
        currency: "eur",
        ...over,
      },
    },
  });

const rowOf = async (id: string) => {
  const [row] = await db.select().from(adoptions).where(eq(adoptions.id, id));
  if (row === undefined) throw new Error("no adoption");
  return row;
};

beforeAll(async () => {
  const started = await startPostgres();
  pg = started.container;
  await runMigrations(started.url);
  db = createDbClient(started.url);
  const kennel = await createAccountWithFounder(db, MASTER_KEY, {
    slug: "allevamento-stripe",
    name: "Allevamento",
    gosinoName: "Zero",
    breeder: true,
  });
  kennelId = kennel.accountId;
  app = make(true);
  bare = make(false);
  await Promise.all([app.ready(), bare.ready()]);
}, 300_000);

afterAll(async () => {
  await app.close();
  await bare.close();
  await db.$client.end();
  await pg.stop();
});

describe("il pagamento di un'adozione, firmato", () => {
  it("firma giusta: la pratica è pagata dall'incassatore, con importo e riferimento; non consegnata", async () => {
    const id = await booked();
    const body = event(id, "evt_ok_1");
    const response = await post(app, body, sign(body));
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ received: true, outcome: "paid" });
    expect(await rowOf(id)).toMatchObject({
      status: "pagata",
      paidVia: "collector",
      paymentProviderRef: "pi_prova_evt_ok_1",
      amountCents: PRICE,
      deliveredAt: null,
    });
  });

  it("Stripe ripete l'evento: stessa risposta, e la riga non cambia (idempotente)", async () => {
    const id = await booked();
    const body = event(id, "evt_replay_1");
    await post(app, body, sign(body));
    const before = await rowOf(id);
    const again = await post(app, body, sign(body));
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual({ received: true, outcome: "replayed" });
    expect((await rowOf(id)).paidAt).toEqual(before.paidAt);
  });

  it("non ha bisogno di un token di casa: la firma è la porta; ma le altre rotte restano chiuse", async () => {
    const id = await booked();
    const body = event(id, "evt_notoken_1");
    expect((await post(app, body, sign(body))).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/v1/adozioni" })).statusCode).toBe(401);
  });
});

describe("la firma non perdona", () => {
  it("assente, sbagliata, di un altro segreto, sul corpo cambiato, o vecchia di oltre 5 minuti: 400, e niente cambia", async () => {
    const id = await booked();
    const body = event(id, "evt_bad_1");
    const tampered = event(id, "evt_bad_1", { amount_total: 1 });
    const attempts: [string, string | undefined, string][] = [
      ["assente", undefined, body],
      ["sbagliata", `t=${String(Math.floor(Date.now() / 1000))},v1=${"0".repeat(64)}`, body],
      ["altro segreto", sign(body, undefined, "whsec_altro"), body],
      ["corpo cambiato dopo la firma", sign(body), tampered],
      ["vecchia", sign(body, Math.floor(Date.now() / 1000) - 400), body],
    ];
    for (const [name, signature, payload] of attempts) {
      expect((await post(app, payload, signature)).statusCode, name).toBe(400);
    }
    expect((await rowOf(id)).status).toBe("prenotata");
  });

  it("senza STRIPE_WEBHOOK_SECRET in configurazione la rotta non esiste: 404 anche con una firma «giusta»", async () => {
    const id = await booked();
    const body = event(id, "evt_bare_1");
    expect((await post(bare, body, sign(body))).statusCode).toBe(404);
    expect((await rowOf(id)).status).toBe("prenotata");
  });
});

describe("il limite sui tentativi sbagliati", () => {
  it("20 firme sbagliate dallo stesso indirizzo: poi 429 con retry-after, e il giornale non cresce più", async () => {
    const limited = make(true);
    await limited.ready();
    try {
      const id = await booked();
      const body = event(id, "evt_lim_1");
      for (let i = 0; i < 20; i += 1) expect((await post(limited, body, sign(body, undefined, "whsec_altro"))).statusCode).toBe(400);
      const rowsBefore = (await db.select().from(auditLog)).length;
      const blocked = await post(limited, body, sign(body, undefined, "whsec_altro"));
      expect(blocked.statusCode).toBe(429);
      expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
      expect((await db.select().from(auditLog)).length).toBe(rowsBefore);
      expect((await rowOf(id)).status).toBe("prenotata");
    } finally {
      await limited.close();
    }
  });

  it("chi bussa giusto non consuma il limite: 25 eventi firmati bene passano tutti", async () => {
    const limited = make(true);
    await limited.ready();
    try {
      const body = JSON.stringify({ id: "evt_ok_many", type: "invoice.paid", data: { object: {} } });
      for (let i = 0; i < 25; i += 1) expect((await post(limited, body, sign(body))).statusCode).toBe(200);
    } finally {
      await limited.close();
    }
  });
});

describe("cosa non è affare del webhook", () => {
  it("un altro tipo di evento o una sessione che non è di un'adozione: 200 «ignorato», niente cambia", async () => {
    const id = await booked();
    const other = JSON.stringify({ id: "evt_o_1", type: "invoice.paid", data: { object: { id: "in_1" } } });
    const response = await post(app, other, sign(other));
    expect(response.json()).toEqual({ received: true, ignored: true });
    const sub = event(id, "evt_s_1", { client_reference_id: `account:${id}`, mode: "subscription" });
    expect((await post(app, sub, sign(sub))).json()).toEqual({ received: true, ignored: true });
    expect((await rowOf(id)).status).toBe("prenotata");
  });

  it("una sessione che dice di essere un'adozione ma ha una forma inattesa: 400 (fallisce chiuso)", async () => {
    const id = await booked();
    const body = event(id, "evt_inv_1", { amount_total: 150.5 });
    expect((await post(app, body, sign(body))).statusCode).toBe(400);
    expect((await rowOf(id)).status).toBe("prenotata");
  });
});

describe("i rifiuti per ragioni di affari: 200 (riprovare non li cambia) e una riga nel giornale", () => {
  it("importo diverso dal prezzo congelato: nessun pagamento, esito «mismatch», e il giornale lo dice senza importo né riferimento", async () => {
    const id = await booked();
    const body = event(id, "evt_SEGRETO_mm", { amount_total: PRICE - 1 });
    const response = await post(app, body, sign(body));
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ received: true, outcome: "mismatch" });
    expect((await rowOf(id)).status).toBe("prenotata");
    const rows = await db.select().from(auditLog).where(eq(auditLog.resourceId, id));
    expect(rows.map((row) => `${row.verb}:${row.outcome}`)).toEqual(["adoption_paid:denied"]);
    for (const row of await db.select().from(auditLog)) {
      for (const value of Object.values(row)) {
        expect(String(value)).not.toContain("SEGRETO");
        expect(value).not.toBe(PRICE - 1);
      }
    }
  });

  it("una pratica annullata: «wrong-state», il denaro è da rimborsare e lo vede chi guarda il giornale", async () => {
    const id = await booked();
    await db.update(adoptions).set({ status: "annullata", cancelledAt: new Date() }).where(eq(adoptions.id, id));
    const body = event(id, "evt_ann_1");
    expect((await post(app, body, sign(body))).json()).toEqual({ received: true, outcome: "wrong-state" });
    const rows = await db.select().from(auditLog).where(eq(auditLog.resourceId, id));
    expect(rows.map((row) => row.outcome)).toEqual(["denied"]);
  });

  it("una pratica che non esiste: «missing»; il prezzo «da concordare»: «no-price»", async () => {
    const ghost = event("00000000-0000-4000-8000-000000000000", "evt_g_1");
    expect((await post(app, ghost, sign(ghost))).json()).toEqual({ received: true, outcome: "missing" });
    const id = await booked(null);
    const body = event(id, "evt_np_1");
    expect((await post(app, body, sign(body))).json()).toEqual({ received: true, outcome: "no-price" });
  });
});
