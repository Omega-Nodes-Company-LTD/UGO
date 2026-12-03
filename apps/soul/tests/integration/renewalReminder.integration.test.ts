import { randomBytes } from "node:crypto";
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { accounts, createDbClient, desires, runMigrations, type DbClient } from "@ugo/db";
import { and, eq, like } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createAccountWithFounder } from "../../src/services/accountService.js";
import { FaceGateway } from "../../src/services/faceGateway.js";
import { PsycheService } from "../../src/services/psycheService.js";
import {
  RENEWAL_REMINDER_PREFIX,
  fileRenewalReminder,
  renewalReminderText,
} from "../../src/services/renewalReminder.js";
import { applyEvent } from "../../src/services/subscriptionEvents.js";
import {
  RENEWAL_NOTICE_DAYS,
  inHouseAsOperator,
  requestCancel,
  withdraw,
} from "../../src/services/subscriptionLifecycle.js";
import { buildServer } from "../../src/server.js";
import { chatFor } from "./helpers/chat.js";
import { connectFace } from "./helpers/faceSocket.js";

/**
 * Il promemoria di rinnovo (ADR-139), su un Postgres vero. Si scrive al collegamento di un muso, **una volta per
 * periodo pagato**, come un desiderio che l'iniziativa dirà; e si ritira quando il rinnovo avviene, la disdetta è
 * chiesta o il recesso è esercitato. Date e fusi sono di PROVA.
 */

const DAY = 86_400_000;
const CONFIG = { trialDays: 30, withdrawalDays: 14 };

let pg: StartedPostgreSqlContainer;
let db: DbClient;
let app: FastifyInstance | undefined;
let counter = 0;

interface Who {
  accountId: string;
  gosinoId: string;
}

async function house(): Promise<Who> {
  counter += 1;
  const made = await createAccountWithFounder(db, randomBytes(32), {
    slug: `rinnovo-${String(counter)}`,
    name: `Casa ${String(counter)}`,
    gosinoName: "Briciola",
  });
  return { accountId: made.accountId, gosinoId: made.gosinoId };
}

const setAccount = (who: Who, patch: Partial<typeof accounts.$inferInsert>) =>
  db.update(accounts).set(patch).where(eq(accounts.id, who.accountId));

/** un abbonamento attivo che si rinnova tra `days` giorni */
const activeIn = (who: Who, days: number) =>
  setAccount(who, {
    subscriptionStatus: "active",
    cancelAtPeriodEnd: false,
    firstPaidAt: new Date(Date.now() - 20 * DAY),
    paidThrough: new Date(Date.now() + days * DAY),
    renewalRemindedFor: null,
  });

const remindersOf = (who: Who) =>
  db
    .select()
    .from(desires)
    .where(and(eq(desires.gosinoId, who.gosinoId), like(desires.text, `${RENEWAL_REMINDER_PREFIX}%`)));

beforeAll(async () => {
  pg = await new PostgreSqlContainer("pgvector/pgvector:pg16").start();
  await runMigrations(pg.getConnectionUri());
  db = createDbClient(pg.getConnectionUri());
}, 180_000);

afterAll(async () => {
  await db.$client.end();
  await pg.stop();
});

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe("il testo", () => {
  it("dice il giorno nel fuso della casa e che si può disdire: mai una cifra, mai un prezzo", () => {
    const text = renewalReminderText(new Date("2027-01-10T10:00:00Z"), "Europe/Rome");
    expect(text).toContain("si rinnova da solo il 10 gennaio");
    expect(text).toContain("disdire");
    expect(text.startsWith(RENEWAL_REMINDER_PREFIX)).toBe(true);
    expect(text).not.toMatch(/€|euro|\d+[.,]\d{2}/iu);
  });

  it("il giorno cambia col fuso: a mezzanotte e mezza di Roma è già il giorno dopo", () => {
    const at = new Date("2027-01-09T23:30:00Z"); // 00:30 del 10 a Roma, ancora il 9 a UTC
    expect(renewalReminderText(at, "Europe/Rome")).toContain("il 10 gennaio");
    expect(renewalReminderText(at, "UTC")).toContain("il 9 gennaio");
  });

  it("un fuso scritto male non fa tacere il promemoria", () => {
    expect(renewalReminderText(new Date("2027-01-10T10:00:00Z"), "Non/Esiste")).toContain("il 10 gennaio");
  });
});

describe("quando si scrive", () => {
  it("entro la finestra, per un abbonamento attivo: un desiderio in attesa, e una volta sola per periodo", async () => {
    const who = await house();
    await activeIn(who, 3);
    expect(await fileRenewalReminder(db, who.gosinoId, RENEWAL_NOTICE_DAYS)).toBe(true);
    const rows = await remindersOf(who);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "pending", kind: "desiderio", dueAt: null });
    // lo stesso periodo non si ripete, nemmeno al collegamento successivo
    expect(await fileRenewalReminder(db, who.gosinoId, RENEWAL_NOTICE_DAYS)).toBe(false);
    expect(await remindersOf(who)).toHaveLength(1);
  });

  it("dieci collegamenti insieme ne scrivono UNO (la rivendicazione è atomica)", async () => {
    const who = await house();
    await activeIn(who, 2);
    const results = await Promise.all(
      Array.from({ length: 10 }, () => fileRenewalReminder(db, who.gosinoId, RENEWAL_NOTICE_DAYS)),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await remindersOf(who)).toHaveLength(1);
  });

  it("non lontano dal rinnovo, non se è stata chiesta la disdetta, non se non è attivo, non se è già passato", async () => {
    const cases: [string, Partial<typeof accounts.$inferInsert>][] = [
      ["lontano (30 giorni)", { paidThrough: new Date(Date.now() + 30 * DAY) }],
      ["disdetta chiesta", { cancelAtPeriodEnd: true }],
      ["in prova", { subscriptionStatus: "trial" }],
      ["sospeso", { subscriptionStatus: "suspended" }],
      ["annullato", { subscriptionStatus: "cancelled" }],
      ["nessuno", { subscriptionStatus: "none" }],
      ["già passato", { paidThrough: new Date(Date.now() - DAY) }],
      ["senza periodo pagato", { paidThrough: null }],
    ];
    for (const [name, patch] of cases) {
      const who = await house();
      await activeIn(who, 3);
      await setAccount(who, patch);
      expect(await fileRenewalReminder(db, who.gosinoId, RENEWAL_NOTICE_DAYS), name).toBe(false);
      expect(await remindersOf(who), name).toHaveLength(0);
    }
  });

  it("un esemplare che non esiste non scrive niente", async () => {
    expect(await fileRenewalReminder(db, "00000000-0000-4000-8000-000000000000", RENEWAL_NOTICE_DAYS)).toBe(false);
  });

  it("un rinnovo nuovo (il periodo si sposta) riapre il promemoria, e il vecchio ancora in attesa non resta in giro", async () => {
    const who = await house();
    await activeIn(who, 3);
    await fileRenewalReminder(db, who.gosinoId, RENEWAL_NOTICE_DAYS);
    // il rinnovo avviene: il periodo pagato si sposta di un mese
    await setAccount(who, { paidThrough: new Date(Date.now() + 33 * DAY) });
    expect(await fileRenewalReminder(db, who.gosinoId, RENEWAL_NOTICE_DAYS)).toBe(false); // ancora lontano
    // ...e un mese dopo si riavvicina
    await setAccount(who, { paidThrough: new Date(Date.now() + 2 * DAY) });
    expect(await fileRenewalReminder(db, who.gosinoId, RENEWAL_NOTICE_DAYS)).toBe(true);
    const rows = await remindersOf(who);
    expect(rows.filter((row) => row.status === "pending")).toHaveLength(1);
    expect(rows.filter((row) => row.status === "expired")).toHaveLength(1);
  });
});

describe("quando si ritira: «si rinnova il …» detto dopo sarebbe una bugia", () => {
  const filed = async (): Promise<Who> => {
    const who = await house();
    await activeIn(who, 3);
    await fileRenewalReminder(db, who.gosinoId, RENEWAL_NOTICE_DAYS);
    expect((await remindersOf(who))[0]?.status).toBe("pending");
    return who;
  };
  const statusOf = async (who: Who) => (await remindersOf(who))[0]?.status;

  it("il rinnovo è pagato (evento `paid`): il vecchio promemoria è ritirato", async () => {
    const who = await filed();
    await applyEvent(db, {
      type: "paid",
      eventId: `rr-paid-${who.accountId}`,
      accountId: who.accountId,
      providerRef: "in_prova_rr",
      periodMonth: "2027-01",
      amountEur: "10.00",
      paidThrough: new Date(Date.now() + 33 * DAY).toISOString(),
    });
    expect(await statusOf(who)).toBe("expired");
  });

  it("l'incassatore annulla (`canceled`) o il pagamento fallisce (`payment_failed`): ritirato", async () => {
    const one = await filed();
    await applyEvent(db, { type: "canceled", eventId: `rr-c-${one.accountId}`, accountId: one.accountId });
    expect(await statusOf(one)).toBe("expired");
    const two = await filed();
    await applyEvent(db, { type: "payment_failed", eventId: `rr-f-${two.accountId}`, accountId: two.accountId });
    expect(await statusOf(two)).toBe("expired");
  });

  it("la disdetta è chiesta dal titolare: non si rinnova più, ritirato", async () => {
    const who = await filed();
    await inHouseAsOperator(db, who.accountId, (tx) => requestCancel(tx, who.accountId));
    expect(await statusOf(who)).toBe("expired");
  });

  it("il recesso è esercitato: ritirato", async () => {
    const who = await filed();
    // dentro i 14 giorni dal primo pagamento: fuori finestra il recesso risponde di no, e non ritira niente
    await setAccount(who, { firstPaidAt: new Date(Date.now() - 2 * DAY) });
    await inHouseAsOperator(db, who.accountId, (tx) => withdraw(tx, who.accountId, CONFIG));
    expect(await statusOf(who)).toBe("expired");
  });

  it("un rimborso (`refunded`) non tocca il promemoria: il rinnovo non è cambiato", async () => {
    const who = await filed();
    await applyEvent(db, {
      type: "refunded",
      eventId: `rr-r-${who.accountId}`,
      accountId: who.accountId,
      providerRef: "rf_prova_rr",
      periodMonth: "2026-12",
      amountEur: "10.00",
    });
    expect(await statusOf(who)).toBe("pending");
  });
});

describe("al collegamento di un muso vero (WebSocket reale)", () => {
  async function serve(who: Who, renewalReminder: boolean): Promise<{ url: string; gateway: FaceGateway }> {
    const psyche = await PsycheService.restore(db, new Date(), who.gosinoId);
    const chat = chatFor(db, who, psyche);
    const gateway = new FaceGateway({
      gosinoId: who.gosinoId,
      db,
      chat,
      psyche,
      ...(renewalReminder && { renewalReminder: true }),
    });
    app = buildServer({ db, mqtt: { url: "mqtt://127.0.0.1:1" }, logger: false, features: { chat, psyche, face: gateway } });
    await app.listen({ host: "127.0.0.1", port: 0 });
    const address = app.server.address();
    if (address === null || typeof address === "string") throw new Error("no address");
    return { url: `ws://127.0.0.1:${String(address.port)}/v1/face`, gateway };
  }

  it("connettendosi, il promemoria compare se è il momento; poi il gateway non ne scrive un altro per lo stesso periodo", async () => {
    const who = await house();
    await activeIn(who, 3);
    const { url, gateway } = await serve(who, true);
    const face = await connectFace(url);
    await face.waitFor("whoami");
    await vi.waitFor(
      async () => {
        expect(await remindersOf(who)).toHaveLength(1);
      },
      { timeout: 10_000, interval: 100 },
    );
    // lo stesso periodo non si ripete: un risultato del gateway, non un'attesa a tempo fisso
    expect(await gateway.fileRenewalReminder()).toBe(false);
    expect(await remindersOf(who)).toHaveLength(1);
    await face.close();
  });

  it("con l'interruttore spento il gateway non scrive niente, anche se è il momento", async () => {
    const who = await house();
    await activeIn(who, 3);
    const { gateway } = await serve(who, false);
    expect(await gateway.fileRenewalReminder()).toBe(false);
    expect(await remindersOf(who)).toHaveLength(0);
  });
});
