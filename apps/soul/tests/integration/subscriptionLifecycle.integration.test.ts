import { randomBytes } from "node:crypto";
import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import {
  accounts,
  auditLog,
  createDbClient,
  type DbClient,
  paymentEvents,
  runMigrations,
  subscriptionPlans,
  subscriptionReceipts,
} from "@ugo/db";
import { startPostgres } from "@ugo/factories";
import { SUBSCRIPTION_STATUSES as MEMORY_STATUSES } from "@ugo/memory";
import { SUBSCRIPTION_STATUSES as FACE_STATUSES, subscriptionLifecycleSchema, subscriptionPlansSchema } from "@ugo/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAccountWithFounder } from "../../src/services/accountService.js";
import { buildServer } from "../../src/server.js";

/**
 * Il ciclo dell'abbonamento (ADR-139) contro un Postgres vero e il server vero: nessun mock.
 * Importi, piani e date sono valori di PROVA.
 *
 * Si prova che la prova (30 giorni, senza carta) la apre solo la casa e una volta, che `active` lo dice
 * soltanto l'incassatore, che gli eventi ripetuti non scrivono due ricevute, che il recesso vale dentro i
 * 14 giorni e non dopo (il confine, da tutti e due i lati), e che spento tutto questo non esiste.
 */

const MASTER_KEY = randomBytes(32);
const DATA_KEY = randomBytes(32);
const COLLECTOR = "k".repeat(48);
const DAY = 86_400_000;
const CONFIG = { trialDays: 30, withdrawalDays: 14 };

let pg: StartedPostgreSqlContainer;
let db: DbClient;
let on: FastifyInstance;
let off: FastifyInstance;

const make = (withPayments: boolean) =>
  buildServer({
    db,
    mqtt: { url: "mqtt://127.0.0.1:1" },
    logger: false,
    features: {
      chat: undefined as never,
      psyche: undefined as never,
      internalToken: "operatore",
      collectorToken: COLLECTOR,
      ...(withPayments && { payments: CONFIG }),
      gosini: { dataKey: DATA_KEY },
    },
  });

const call = (server: FastifyInstance, method: "GET" | "POST", url: string, token?: string, body?: unknown) =>
  server.inject({
    method,
    url,
    headers: {
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
    },
    ...(body === undefined ? {} : { payload: JSON.stringify(body) }),
  });

let sequence = 0;
async function house(): Promise<{ id: string; token: string }> {
  sequence += 1;
  const made = await createAccountWithFounder(db, MASTER_KEY, {
    slug: `casa-${String(sequence)}`,
    name: `Casa ${String(sequence)}`,
    gosinoName: "Zero",
  });
  return { id: made.accountId, token: made.ownerToken };
}

const paid = (accountId: string, id: string, extra: Record<string, unknown> = {}) => ({
  type: "paid",
  eventId: id,
  accountId,
  providerRef: `in_prova_${id}`,
  periodMonth: "2026-12",
  amountEur: "10.00",
  paidThrough: new Date(Date.now() + 30 * DAY).toISOString(),
  ...extra,
});
const event = (id: string, type: string, accountId: string) => ({ type, eventId: id, accountId });
/** `null` = nessun segreto (un `undefined` farebbe scattare il valore di default, e il test mentirebbe) */
const send = (body: unknown, token: string | null = COLLECTOR) =>
  call(on, "POST", "/v1/subscription-events", token ?? undefined, body);

const rowOf = async (id: string) => {
  const [row] = await db.select().from(accounts).where(eq(accounts.id, id));
  if (row === undefined) throw new Error("no account");
  return row;
};
const receiptsOf = (id: string) => db.select().from(subscriptionReceipts).where(eq(subscriptionReceipts.accountId, id));

beforeAll(async () => {
  const started = await startPostgres();
  pg = started.container;
  await runMigrations(started.url);
  db = createDbClient(started.url);
  await db.insert(subscriptionPlans).values([
    { code: "base", label: "Base", monthlyPriceEur: "10.00" },
    { code: "vecchio", label: "Vecchio", monthlyPriceEur: "5.00", active: false },
  ]);
  on = make(true);
  off = make(false);
  await Promise.all([on.ready(), off.ready()]);
}, 300_000);

afterAll(async () => {
  await on.close();
  await off.close();
  await db.$client.end();
  await pg.stop();
});

describe("spento (UGO_PAYMENTS=off), tutto questo non esiste", () => {
  it("le rotte della casa e quella degli eventi rispondono 404, e lo stato non si muove", async () => {
    const h = await house();
    expect((await call(off, "GET", "/v1/account/subscription", h.token)).statusCode).toBe(404);
    expect((await call(off, "POST", "/v1/account/subscription/trial", h.token, { plan: "base" })).statusCode).toBe(404);
    expect((await call(off, "POST", "/v1/account/subscription/withdraw", h.token, {})).statusCode).toBe(404);
    expect((await call(off, "POST", "/v1/subscription-events", COLLECTOR, paid(h.id, "off1"))).statusCode).toBe(404);
    expect((await rowOf(h.id)).subscriptionStatus).toBe("none");
    expect(await receiptsOf(h.id)).toHaveLength(0);
  });
});

describe("la prova: senza carta, una volta, solo dalla casa", () => {
  it("la casa la apre: `trial`, finisce tra 30 giorni, e il piano è quello scelto", async () => {
    const h = await house();
    const before = Date.now();
    const response = await call(on, "POST", "/v1/account/subscription/trial", h.token, { plan: "base" });
    expect(response.statusCode).toBe(201);
    const row = await rowOf(h.id);
    expect(row).toMatchObject({ subscriptionStatus: "trial", subscriptionPlan: "base" });
    expect(row.trialEndsAt?.getTime()).toBeGreaterThanOrEqual(before + 30 * DAY - 1000);
    expect(row.trialEndsAt?.getTime()).toBeLessThanOrEqual(Date.now() + 30 * DAY + 1000);
    // nessuna ricevuta, nessun evento: una prova non costa e non registra denaro
    expect(await receiptsOf(h.id)).toHaveLength(0);
  });

  it("si apre una volta sola: la seconda è 409", async () => {
    const h = await house();
    await call(on, "POST", "/v1/account/subscription/trial", h.token, { plan: "base" });
    const again = await call(on, "POST", "/v1/account/subscription/trial", h.token, { plan: "base" });
    expect(again.statusCode).toBe(409);
  });

  it("un piano che non c'è o è disattivato, o un corpo con campi in più, è 400", async () => {
    const h = await house();
    for (const body of [{ plan: "inesistente" }, { plan: "vecchio" }, { plan: "base", status: "active" }, {}]) {
      const response = await call(on, "POST", "/v1/account/subscription/trial", h.token, body);
      expect(response.statusCode, JSON.stringify(body)).toBe(400);
    }
    expect((await rowOf(h.id)).subscriptionStatus).toBe("none");
  });

  it("senza token è 401, e il token di un'altra casa non apre la mia prova", async () => {
    const mine = await house();
    const other = await house();
    expect((await call(on, "POST", "/v1/account/subscription/trial", undefined, { plan: "base" })).statusCode).toBe(401);
    const response = await call(on, "POST", `/v1/account/subscription/trial?account=${mine.id}`, other.token, { plan: "base" });
    expect([403, 404]).toContain(response.statusCode);
    expect((await rowOf(mine.id)).subscriptionStatus).toBe("none");
  });

  it("scaduta, diventa sospesa quando qualcuno guarda (nessun battito), e il giorno finito non c'è", async () => {
    const h = await house();
    await call(on, "POST", "/v1/account/subscription/trial", h.token, { plan: "base" });
    await db
      .update(accounts)
      .set({ trialStartedAt: new Date(Date.now() - 31 * DAY), trialEndsAt: new Date(Date.now() - DAY) })
      .where(eq(accounts.id, h.id));
    // finché nessuno guarda, la riga resta com'è
    expect((await rowOf(h.id)).subscriptionStatus).toBe("trial");
    const read = await call(on, "GET", "/v1/account/subscription", h.token);
    expect(read.json()).toMatchObject({ status: "suspended", trialDaysLeft: null });
    expect((await rowOf(h.id)).subscriptionStatus).toBe("suspended");
  });

  it("una prova in corso dice quanti giorni restano", async () => {
    const h = await house();
    await call(on, "POST", "/v1/account/subscription/trial", h.token, { plan: "base" });
    const read = await call(on, "GET", "/v1/account/subscription", h.token);
    expect(read.json()).toMatchObject({ status: "trial", trialDaysLeft: 30, trialDays: 30, withdrawalDays: 14 });
  });
});

describe("gli eventi dell'incassatore: l'unico modo di diventare `active`", () => {
  it("il segreto sbagliato, nessun segreto, un token di casa o di operatore: 401, e niente cambia", async () => {
    const h = await house();
    for (const token of ["x".repeat(48), null, h.token, "operatore"]) {
      const response = await send(paid(h.id, "auth1"), token);
      expect(response.statusCode, String(token)).toBe(401);
    }
    expect((await rowOf(h.id)).subscriptionStatus).toBe("none");
    expect(await receiptsOf(h.id)).toHaveLength(0);
  });

  it("un titolare non può dirsi pagato: né dalla rotta della prova né con un corpo furbo", async () => {
    const h = await house();
    const response = await call(on, "POST", "/v1/account/subscription/trial", h.token, { plan: "base", status: "active" });
    expect(response.statusCode).toBe(400);
    expect((await rowOf(h.id)).subscriptionStatus).toBe("none");
  });

  it("`paid`: attivo, periodo pagato, primo pagamento, e una ricevuta col riferimento", async () => {
    const h = await house();
    const body = paid(h.id, "e1");
    const response = await send(body);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ applied: true });
    const row = await rowOf(h.id);
    expect(row.subscriptionStatus).toBe("active");
    expect(row.firstPaidAt).not.toBeNull();
    expect(row.paidThrough?.toISOString()).toBe(body.paidThrough);
    const receipts = await receiptsOf(h.id);
    expect(receipts).toHaveLength(1);
    expect(receipts[0]).toMatchObject({ kind: "receipt", amountEur: "10.00", periodMonth: "2026-12", documentRef: "in_prova_e1" });
  });

  it("lo stesso evento ripetuto non scrive una seconda ricevuta (idempotente)", async () => {
    const h = await house();
    await send(paid(h.id, "r1"));
    const again = await send(paid(h.id, "r1"));
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual({ replayed: true });
    expect(await receiptsOf(h.id)).toHaveLength(1);
    expect(await db.select().from(paymentEvents).where(eq(paymentEvents.providerEventId, "r1"))).toHaveLength(1);
  });

  it("il rinnovo: un altro mese, un'altra ricevuta, e il primo pagamento non si sposta", async () => {
    const h = await house();
    await send(paid(h.id, "n1"));
    const first = (await rowOf(h.id)).firstPaidAt;
    await send(paid(h.id, "n2", { periodMonth: "2027-01" }));
    expect(await receiptsOf(h.id)).toHaveLength(2);
    expect((await rowOf(h.id)).firstPaidAt).toEqual(first);
  });

  it("`payment_failed` sospende solo un abbonamento attivo; un nuovo `paid` lo riattiva", async () => {
    const h = await house();
    await send(event("f0", "payment_failed", h.id)); // `none`: non si sospende niente
    expect((await rowOf(h.id)).subscriptionStatus).toBe("none");
    await send(paid(h.id, "f1"));
    await send(event("f2", "payment_failed", h.id));
    expect((await rowOf(h.id)).subscriptionStatus).toBe("suspended");
    await send(paid(h.id, "f3", { periodMonth: "2027-01" }));
    expect((await rowOf(h.id)).subscriptionStatus).toBe("active");
  });

  it("`canceled` chiude; `refunded` scrive lo storno e l'incassato scende", async () => {
    const h = await house();
    await send(paid(h.id, "c1"));
    await send(event("c2", "canceled", h.id));
    expect((await rowOf(h.id)).subscriptionStatus).toBe("cancelled");
    const refund = await send({ type: "refunded", eventId: "c3", accountId: h.id, providerRef: "rf_prova_c3", periodMonth: "2026-12", amountEur: "10.00" });
    expect(refund.statusCode).toBe(200);
    const receipts = await receiptsOf(h.id);
    expect(receipts.map((row) => row.kind).sort()).toEqual(["receipt", "reversal"]);
  });

  it("una casa che non esiste è 404 e NON consuma l'id dell'evento (chi incassa può correggere e rimandare)", async () => {
    const response = await send(paid("00000000-0000-4000-8000-000000000000", "ghost1"));
    expect(response.statusCode).toBe(404);
    expect(await db.select().from(paymentEvents).where(eq(paymentEvents.providerEventId, "ghost1"))).toHaveLength(0);
  });

  it("corpi sbagliati: 400 e niente cambia (campi in più, importo zero o negativo, mese impossibile, riferimento con spazi)", async () => {
    const h = await house();
    const bad = [
      paid(h.id, "v1", { nome: "Marta" }),
      paid(h.id, "v2", { amountEur: "0" }),
      paid(h.id, "v3", { amountEur: "-5" }),
      paid(h.id, "v4", { amountEur: "10.005" }),
      paid(h.id, "v5", { periodMonth: "2026-13" }),
      paid(h.id, "v6", { providerRef: "riferimento con spazi" }),
      paid(h.id, "v7", { paidThrough: "domani" }),
      { type: "boh", eventId: "v8", accountId: h.id },
    ];
    for (const body of bad) expect((await send(body)).statusCode, JSON.stringify(body)).toBe(400);
    expect((await rowOf(h.id)).subscriptionStatus).toBe("none");
    expect(await receiptsOf(h.id)).toHaveLength(0);
  });

  it("il giornale ha la casa e l'esito: mai importo, riferimento né id dell'evento", async () => {
    const h = await house();
    await send(paid(h.id, "SEGRETO-evento-9", { providerRef: "in_SEGRETO_9", amountEur: "73.21" }));
    const rows = await db.select().from(auditLog).where(eq(auditLog.resourceId, h.id));
    expect(rows.map((row) => `${row.verb}:${row.outcome}`)).toEqual(["subscription_event:ok"]);
    for (const row of await db.select().from(auditLog)) {
      for (const value of Object.values(row)) {
        expect(String(value)).not.toContain("SEGRETO");
        expect(String(value)).not.toContain("73.21");
      }
    }
  });
});

describe("il recesso: dentro i 14 giorni dal primo pagamento, il confine da tutti e due i lati", () => {
  const paidAgo = async (ms: number) => {
    const h = await house();
    await send(paid(h.id, `w${String(++sequence)}`));
    await db.update(accounts).set({ firstPaidAt: new Date(Date.now() - ms) }).where(eq(accounts.id, h.id));
    return h;
  };
  const withdraw = (h: { token: string }) => call(on, "POST", "/v1/account/subscription/withdraw", h.token, {});

  it("a 13 giorni e 23 ore: recede, `cancelled`, e il rimborso è segnalato (non eseguito)", async () => {
    const h = await paidAgo(14 * DAY - 3_600_000);
    const response = await withdraw(h);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "cancelled", refundDue: true });
    const row = await rowOf(h.id);
    expect(row.subscriptionStatus).toBe("cancelled");
    expect(row.withdrawnAt).not.toBeNull();
    // il recesso non scrive lo storno: lo scrive l'evento `refunded`, quando il rimborso avviene davvero
    expect((await receiptsOf(h.id)).map((r) => r.kind)).toEqual(["receipt"]);
  });

  it("a 14 giorni e 1 ora: 409, con il giorno in cui è finito, e l'abbonamento resta attivo", async () => {
    const h = await paidAgo(14 * DAY + 3_600_000);
    const response = await withdraw(h);
    expect(response.statusCode).toBe(409);
    expect(response.json<{ endedOn: string }>().endedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    expect((await rowOf(h.id)).subscriptionStatus).toBe("active");
  });

  it("senza un abbonamento attivo (nessuno, in prova) è 409; due volte è 409", async () => {
    const none = await house();
    expect((await withdraw(none)).statusCode).toBe(409);
    const trial = await house();
    await call(on, "POST", "/v1/account/subscription/trial", trial.token, { plan: "base" });
    expect((await withdraw(trial)).statusCode).toBe(409);
    const once = await paidAgo(DAY);
    expect((await withdraw(once)).statusCode).toBe(200);
    expect((await withdraw(once)).statusCode).toBe(409);
  });

  it("riabbonarsi dopo il recesso apre una finestra nuova: è un contratto nuovo", async () => {
    const h = await paidAgo(2 * DAY);
    await withdraw(h);
    await send(paid(h.id, `again${String(++sequence)}`, { periodMonth: "2027-01" }));
    const row = await rowOf(h.id);
    expect(row).toMatchObject({ subscriptionStatus: "active", withdrawnAt: null });
    expect(Date.now() - (row.firstPaidAt?.getTime() ?? 0)).toBeLessThan(60_000);
  });

  it("la lettura dice fino a quando si può recedere", async () => {
    const h = await paidAgo(DAY);
    const read = (await call(on, "GET", "/v1/account/subscription", h.token)).json<{ withdrawalEndsAt: string; firstPaidAt: string }>();
    expect(new Date(read.withdrawalEndsAt).getTime() - new Date(read.firstPaidAt).getTime()).toBe(14 * DAY);
  });
});

describe("la disdetta: resta attivo fino a fine periodo", () => {
  it("chiesta, non ferma niente adesso; ripetuta è la stessa risposta; senza abbonamento è 409", async () => {
    const h = await house();
    await send(paid(h.id, `d${String(++sequence)}`));
    const first = await call(on, "POST", "/v1/account/subscription/cancel", h.token, {});
    expect(first.json()).toEqual({ cancelAtPeriodEnd: true, alreadyRequested: false });
    expect(await rowOf(h.id)).toMatchObject({ subscriptionStatus: "active", cancelAtPeriodEnd: true });
    const again = await call(on, "POST", "/v1/account/subscription/cancel", h.token, {});
    expect(again.json()).toEqual({ cancelAtPeriodEnd: true, alreadyRequested: true });
    const none = await house();
    expect((await call(on, "POST", "/v1/account/subscription/cancel", none.token, {})).statusCode).toBe(409);
  });
});

describe("il rinnovo automatico si dice prima che avvenga", () => {
  const read = async (h: { token: string }) =>
    (await call(on, "GET", "/v1/account/subscription", h.token)).json<{
      renewsOn: string | null;
      endsOn: string | null;
      renewalSoon: boolean;
    }>();

  it("lontano: la data del rinnovo c'è e non è «tra poco»; a pochi giorni lo diventa", async () => {
    const far = await house();
    await send(paid(far.id, `rn${String(++sequence)}`));
    expect(await read(far)).toMatchObject({ renewalSoon: false, endsOn: null });
    expect((await read(far)).renewsOn).not.toBeNull();

    const near = await house();
    await send(paid(near.id, `rn${String(++sequence)}`, { paidThrough: new Date(Date.now() + 3 * DAY).toISOString() }));
    expect((await read(near)).renewalSoon).toBe(true);
  });

  it("dopo la disdetta non c'è più un rinnovo: c'è la fine del periodo", async () => {
    const h = await house();
    await send(paid(h.id, `rn${String(++sequence)}`));
    await call(on, "POST", "/v1/account/subscription/cancel", h.token, {});
    expect(await read(h)).toMatchObject({ renewsOn: null, renewalSoon: false });
    expect((await read(h)).endsOn).not.toBeNull();
  });

  it("senza abbonamento attivo non c'è né rinnovo né fine", async () => {
    const h = await house();
    expect(await read(h)).toMatchObject({ renewsOn: null, endsOn: null, renewalSoon: false });
  });
});

describe("il contratto con il muso (la giunzione di apps/face)", () => {
  // il muso legge la risposta con lo schema condiviso: se soul cambia un nome o una forma, il muso non
  // disegna più nulla e nessun test del muso lo sa. Qui la risposta VERA, in ogni stato, passa dallo schema.
  const read = async (h: { token: string }): Promise<unknown> =>
    (await call(on, "GET", "/v1/account/subscription", h.token)).json<unknown>();

  it("la risposta di soul, in ogni stato, è quella che il muso sa leggere", async () => {
    const none = await house();
    const trial = await house();
    await call(on, "POST", "/v1/account/subscription/trial", trial.token, { plan: "base" });
    const active = await house();
    await send(paid(active.id, `ct${String(++sequence)}`));
    const cancelled = await house();
    await send(paid(cancelled.id, `ct${String(++sequence)}`));
    await call(on, "POST", "/v1/account/subscription/withdraw", cancelled.token, {});
    for (const [name, h] of [["none", none], ["trial", trial], ["active", active], ["cancelled", cancelled]] as const) {
      const parsed = subscriptionLifecycleSchema.safeParse(await read(h));
      expect(parsed.success, `${name}: ${JSON.stringify(parsed.error?.issues)}`).toBe(true);
    }
  });

  it("gli stati del contratto sono quelli di soul (nessuno scarto fra le due liste)", () => {
    expect([...FACE_STATUSES]).toEqual([...MEMORY_STATUSES]);
  });
});

describe("la scelta del piano per la prova: codice e nome, mai il prezzo", () => {
  it("spento non esiste (404); acceso vuole un token valido (401 senza)", async () => {
    const h = await house();
    expect((await call(off, "GET", "/v1/account/subscription/plans", h.token)).statusCode).toBe(404);
    expect((await call(on, "GET", "/v1/account/subscription/plans")).statusCode).toBe(401);
  });

  it("elenca solo i piani ATTIVI, con codice e nome e nient'altro: il prezzo è dell'operatore", async () => {
    const h = await house();
    const response = await call(on, "GET", "/v1/account/subscription/plans", h.token);
    expect(response.statusCode).toBe(200);
    const body = response.json<{ plans: Record<string, unknown>[] }>();
    expect(body.plans).toEqual([{ code: "base", label: "Base" }]); // «vecchio» è disattivato
    expect(JSON.stringify(body)).not.toContain("10.00");
    expect(subscriptionPlansSchema.safeParse(body).success).toBe(true);
  });
});
