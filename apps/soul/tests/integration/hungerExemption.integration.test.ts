import { randomBytes } from "node:crypto";
import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import {
  accounts,
  budgetLedger,
  createDbClient,
  customerGosini,
  customers,
  type DbClient,
  runMigrations,
} from "@ugo/db";
import { openRouterKey, REFUSED_MODEL, startPostgres } from "@ugo/factories";
import { HUNGRY_REPLY, LlmClient } from "@ugo/memory";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAccountWithFounder } from "../../src/services/accountService.js";
import { buildServer } from "../../src/server.js";

/**
 * La fame non punisce chi paga né chi lavora (UGOMKT-19, ADR-142), su database vero.
 *
 * Come in `piggybank.integration.test.ts`, il provider non si finge: `REFUSED_MODEL` è rifiutato da
 * OpenRouter VERO con un 4xx. Quindi due esiti distinti e leggibili:
 *  - la fame ferma la chiamata → risposta degradata `HUNGRY_REPLY`, **nessuna eccezione**;
 *  - la fame NON la ferma → la chiamata arriva al provider e il provider la rifiuta → **eccezione**.
 * «Eccezione» è la prova che il guard ha lasciato passare; non dice nulla sulla qualità della risposta.
 */

const MASTER_KEY = randomBytes(32);

let pg: StartedPostgreSqlContainer;
let db: DbClient;
let app: FastifyInstance;
let houseId: string;
let token: string;
let who: string;

const clientFor = (gosinoId: string): LlmClient =>
  new LlmClient({
    db,
    apiKey: openRouterKey(),
    model: REFUSED_MODEL,
    dailyBudgetUsd: 1,
    accountId: houseId,
    gosinoId,
  });

const piggyBank = (gosinoId: string) =>
  app.inject({
    method: "GET",
    url: `/v1/gosini/${gosinoId}/piggybank`,
    headers: { authorization: `Bearer ${token}` },
  });

const setStatus = (status: string) =>
  db.update(accounts).set({ subscriptionStatus: status }).where(eq(accounts.id, houseId));

interface Bank {
  hungry: boolean;
  hungerExempt: string | null;
  balanceUsd: number;
}

beforeAll(async () => {
  const started = await startPostgres();
  pg = started.container;
  await runMigrations(started.url);
  db = createDbClient(started.url);

  const house = await createAccountWithFounder(db, MASTER_KEY, {
    slug: "casa-esente",
    name: "Esente",
    gosinoName: "Ghiotto",
  });
  houseId = house.accountId;
  token = house.ownerToken;
  who = house.gosinoId;
  // pancia vuota e metabolismo acceso: la condizione in cui, prima di ADR-142, avrebbe sempre fame
  await db.update(accounts).set({ metabolism: true }).where(eq(accounts.id, houseId));

  app = buildServer({
    db,
    mqtt: { url: "mqtt://127.0.0.1:1" },
    logger: false,
    features: {
      chat: undefined as never,
      psyche: undefined as never,
      internalToken: "operatore",
      gosini: {},
    },
  });
  await app.ready();
}, 240_000);

afterAll(async () => {
  await app.close();
  await db.$client.end();
  await pg.stop();
});

describe("senza abbonamento la fame è quella di sempre (ADR-072)", () => {
  it("metabolismo acceso, saldo zero, nessun abbonamento: ha fame e non chiama il provider", async () => {
    const bank = (await piggyBank(who)).json<Bank>();
    expect(bank).toMatchObject({ hungry: true, hungerExempt: null });
    const result = await clientFor(who).chat({ channel: "home", userText: "ciao" });
    expect(result).toMatchObject({ degraded: true, text: HUNGRY_REPLY });
  });

  it("un abbonamento sospeso o cancellato non esenta", async () => {
    for (const status of ["suspended", "cancelled"]) {
      await setStatus(status);
      const bank = (await piggyBank(who)).json<Bank>();
      expect(bank, status).toMatchObject({ hungry: true, hungerExempt: null });
      expect((await clientFor(who).chat({ channel: "home", userText: "ciao" })).text, status).toBe(HUNGRY_REPLY);
    }
  });
});

describe("un abbonato non ha mai fame", () => {
  it("attivo o in prova: il saldo si vede (è zero), ma non scatta la fame e la chiamata arriva al provider", async () => {
    for (const status of ["active", "trial"]) {
      await setStatus(status);
      const bank = (await piggyBank(who)).json<Bank>();
      expect(bank, status).toMatchObject({ hungry: false, hungerExempt: "subscription", balanceUsd: 0 });
      // il provider rifiuta il modello finto: l'eccezione è la prova che il guard non ha detto «ho fame»
      await expect(clientFor(who).chat({ channel: "home", userText: "ciao" }), status).rejects.toThrow();
    }
  });

  it("anche con il saldo NEGATIVO (ha consumato più di quanto ha ricevuto) non ha fame", async () => {
    await setStatus("active");
    await db.insert(budgetLedger).values({
      accountId: houseId,
      gosinoId: who,
      date: "2026-08-17",
      provider: "openrouter",
      model: "deepseek/deepseek-v4-flash",
      costUsd: "0.300000",
    });
    const bank = (await piggyBank(who)).json<Bank>();
    expect(bank.balanceUsd).toBeLessThan(0);
    expect(bank).toMatchObject({ hungry: false, hungerExempt: "subscription" });
  });

  it("il tetto della casa continua a fermarlo: l'esenzione toglie la fame, non il muro di costo", async () => {
    await setStatus("active");
    await db.update(accounts).set({ dailyBudgetUsd: "0.0001" }).where(eq(accounts.id, houseId));
    // il giorno della CASA (Europe/Rome), non quello UTC: come in piggybank.integration.test.ts
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
    await db.insert(budgetLedger).values({
      accountId: houseId,
      gosinoId: who,
      date: today,
      provider: "openrouter",
      model: "deepseek/deepseek-v4-flash",
      costUsd: "1.000000",
    });
    const result = await clientFor(who).chat({ channel: "home", userText: "ciao" });
    expect(result.degraded).toBe(true);
    // è il messaggio del TETTO: dire «ho fame» a un abbonato per un limite di costo sarebbe proprio la bugia da evitare
    expect(result.text).not.toBe(HUNGRY_REPLY);
    await db.update(accounts).set({ dailyBudgetUsd: null }).where(eq(accounts.id, houseId));
    await db.delete(budgetLedger).where(eq(budgetLedger.accountId, houseId));
  });
});

describe("un gosino da lavoro non ha fame", () => {
  it("con almeno un cliente assegnato, anche senza abbonamento", async () => {
    await setStatus("none");
    expect((await piggyBank(who)).json<Bank>()).toMatchObject({ hungry: true, hungerExempt: null });

    const [customer] = await db
      .insert(customers)
      .values({ accountId: houseId, name: "Cliente", slug: "cliente-uno" })
      .returning({ id: customers.id });
    if (customer === undefined) throw new Error("customer not created");
    await db.insert(customerGosini).values({ accountId: houseId, customerId: customer.id, gosinoId: who });

    expect((await piggyBank(who)).json<Bank>()).toMatchObject({ hungry: false, hungerExempt: "work" });
    await expect(clientFor(who).chat({ channel: "home", userText: "ciao" })).rejects.toThrow();

    // sciolto il rapporto, la fame torna: la regola segue i clienti, non è un marchio sul gosino
    await db.delete(customerGosini).where(eq(customerGosini.gosinoId, who));
    expect((await piggyBank(who)).json<Bank>()).toMatchObject({ hungry: true, hungerExempt: null });
  });
});
