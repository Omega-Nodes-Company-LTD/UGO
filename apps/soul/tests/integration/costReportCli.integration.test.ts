import { readFile } from "node:fs/promises";
import { type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import {
  accounts,
  budgetLedger,
  createDbClient,
  exchangeRates,
  runMigrations,
  subscriptionPlans,
  subscriptionReceipts,
  type DbClient,
} from "@ugo/db";
import { startPostgres } from "@ugo/factories";
import {
  DEFAULT_CHAT_MODEL,
  DEFAULT_EMBED_MODEL,
  DEFAULT_STT_MODEL,
  DEFAULT_TTS_MODEL,
  DEFAULT_VISION_MODEL,
  windowStart,
} from "@ugo/memory";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { aggregatesSchema, toInstallation } from "../../src/cli/aggregates.js";
import { renderCfo } from "../../src/cli/cfo.js";
import { collectInstallation } from "../../src/cli/collectInstallation.js";
import { buildNumbers } from "../../src/cli/costReport.js";
import { addGosino, createHouse, type TestHouse } from "./helpers/tenancy.js";

/**
 * `ugo cost-report` sul database vero (UGOMKT-7): attraversa le case, quindi vuole la connessione
 * dell'owner. Sotto `ugo_app` (il ruolo a cui la sicurezza per riga si applica) non può vedere tutto,
 * e il file deve dire «non misurato» invece di presentare un numero parziale come l'installazione intera.
 */

const APP_PASSWORD = "app-pw-costi";
const MODELS = {
  chat: DEFAULT_CHAT_MODEL,
  voice: DEFAULT_TTS_MODEL,
  embeddings: DEFAULT_EMBED_MODEL,
  dictation: DEFAULT_STT_MODEL,
  vision: DEFAULT_VISION_MODEL,
};

let pg: StartedPostgreSqlContainer;
let owner: DbClient;
let appDb: DbClient;
let casaA: TestHouse;
let casaB: TestHouse;

async function spend(house: TestHouse, gosinoId: string, date: string, costUsd: string): Promise<void> {
  await owner.insert(budgetLedger).values({
    accountId: house.id,
    gosinoId,
    date,
    provider: "openrouter",
    model: DEFAULT_CHAT_MODEL,
    costUsd,
  });
}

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

  casaA = await createHouse(owner, "casa-cli-a");
  const secondoA = await addGosino(owner, casaA, "Nino");
  casaB = await createHouse(owner, "casa-cli-b");
  // A ha un tetto proprio (0,40): il 2 novembre le sue due creature fanno 0,40 e lo raggiungono
  await owner.update(accounts).set({ dailyBudgetUsd: "0.4000" }).where(eq(accounts.id, casaA.id));
  await spend(casaA, casaA.gosinoId, "2026-11-02", "0.300000");
  await spend(casaA, secondoA, "2026-11-02", "0.100000");
  await spend(casaB, casaB.gosinoId, "2026-11-02", "1.000000");
}, 240_000);

afterAll(async () => {
  await owner.$client.end();
  await appDb.$client.end();
  await pg.stop();
});

const options = {
  models: MODELS,
  today: "2026-11-30",
  months: 6,
  defaultDailyCapUsd: 0.5,
  capAlertDays: 1,
  attestedReal: true,
  now: new Date("2026-12-01T10:00:00Z"),
};

describe("collectInstallation + buildNumbers sul database vero", () => {
  it("l'owner vede tutte le case: media e mediana sull'installazione, non su una casa", async () => {
    const input = await collectInstallation(owner, "2026-06-01");
    expect(input.connectionIsOwner).toBe(true);
    // le due case del test + quella che le migrazioni seminano
    expect(input.houses).toBe(3);

    const numbers = buildNumbers(input, options);
    expect(numbers.measured).toBe(true);
    expect(numbers.gosinoMonths).toBe(3);
    // 0,30 / 0,10 / 1,00 → media 0,466667, mediana 0,30
    expect(numbers.perGosinoMonth).toMatchObject({ meanUsd: 0.466667, medianUsd: 0.3, maxUsd: 1 });
    // A ha toccato il suo tetto (0,40) e B il tetto di processo (0,50): con soglia di un giorno, due case
    expect(numbers.dailyCap).toMatchObject({ housesWithOwnCap: 1, housesOverAlertThreshold: 2 });
  });

  it("il file non contiene nessun id di casa o di creatura", async () => {
    const numbers = buildNumbers(await collectInstallation(owner, "2026-06-01"), options);
    const text = JSON.stringify(numbers);
    for (const id of [casaA.id, casaA.gosinoId, casaB.id, casaB.gosinoId]) expect(text).not.toContain(id);
  });

  it("il CFO legge il file misurato e dice la mediana vera", async () => {
    const numbers = buildNumbers(await collectInstallation(owner, "2026-06-01"), options);
    expect(renderCfo(numbers)).toContain("$0.3000");
  });

  it("sotto ugo_app la query riesce ma vede ZERO spese: il file non lo spaccia per l'installazione", async () => {
    // misurato sul database vero: senza una casa dichiarata la sicurezza per riga non mostra nessuna riga
    // del registro (e le case sì). Senza il controllo sul ruolo il file direbbe «nessuna spesa» come se
    // fosse la verità.
    const input = await collectInstallation(appDb, "2026-06-01");
    expect(input.rows).toHaveLength(0);
    expect(input.connectionIsOwner).toBe(false);
    const numbers = buildNumbers(input, options);
    expect(numbers.measured).toBe(false);
    expect(numbers.unmeasuredReasons.join(" ")).toContain("owner");
    expect(() => renderCfo(numbers)).toThrow();
  });
});

describe("docs/finance/aggregati.sql — la query da portare sull'istanza vera", () => {
  // 24 mesi: i dati del test sono di ottobre e novembre 2026, e la finestra parte da «oggi»
  const readQuery = async (): Promise<string> => {
    const text = await readFile(new URL("../../../../docs/finance/aggregati.sql", import.meta.url), "utf8");
    expect(text, "il numero di mesi della query è cambiato: aggiorna il test").toContain("6::int as mesi");
    return text.replace("6::int as mesi", "24::int as mesi");
  };

  const run = async (db: DbClient): Promise<unknown> => {
    const result = await db.execute(sql.raw(await readQuery()));
    const rows = (Array.isArray(result) ? result : (result as { rows: unknown[] }).rows) as { aggregati: unknown }[];
    return rows[0]?.aggregati;
  };

  it("dà gli stessi numeri del codice che legge il database: la query e la CLI non possono divergere", async () => {
    const aggregates = aggregatesSchema.parse(await run(owner));
    const fromQuery = buildNumbers(toInstallation(aggregates), {
      ...options,
      today: aggregates.today,
      months: aggregates.months,
    });
    const fromCode = buildNumbers(await collectInstallation(owner, windowStart(aggregates.today, aggregates.months)), {
      ...options,
      today: aggregates.today,
      months: aggregates.months,
    });
    expect(fromQuery.measured).toBe(true);
    expect(fromQuery.perGosinoMonth).toEqual(fromCode.perGosinoMonth);
    expect(fromQuery.monthly).toEqual(fromCode.monthly);
    expect(fromQuery.categoryShare).toEqual(fromCode.categoryShare);
    expect(fromQuery.dailyCap).toEqual(fromCode.dailyCap);
    expect(fromQuery.gosinoMonths).toBe(fromCode.gosinoMonths);
    expect(fromQuery.houses).toBe(fromCode.houses);
  });

  it("non lascia uscire nessun id vero: né di case, né di creature", async () => {
    const text = JSON.stringify(await run(owner));
    for (const id of [casaA.id, casaA.gosinoId, casaB.id, casaB.gosinoId]) expect(text).not.toContain(id);
    expect(text).toMatch(/"g1"/);
    expect(text).toMatch(/"a1"/);
  });

  it("abbonamenti, budget e avvisi escono anonimi e danno gli stessi conteggi del codice (UGOMKT-7)", async () => {
    // il piano non è più testo libero (ADR-135: è una chiave del listino) e la sua privacy è provata dal test sul
    // listino qui sotto; qui restano stato, budget e avvisi
    await owner
      .update(accounts)
      .set({ subscriptionStatus: "active", monthlyBudgetUsd: "12.0000", warningScope: "active_subscriptions", warningDays: 5 })
      .where(eq(accounts.id, casaA.id));
    const raw = await run(owner);
    const text = JSON.stringify(raw);
    for (const id of [casaA.id, casaB.id]) expect(text).not.toContain(id);

    const aggregates = aggregatesSchema.parse(raw);
    const shared = { today: aggregates.today, months: aggregates.months };
    const fromQuery = buildNumbers(toInstallation(aggregates), { ...options, ...shared });
    const fromCode = buildNumbers(await collectInstallation(owner, windowStart(aggregates.today, aggregates.months)), { ...options, ...shared });
    expect(fromQuery.subscriptions).toEqual(fromCode.subscriptions);
    expect(fromQuery.budgets).toEqual(fromCode.budgets);
    expect(fromQuery.warning).toEqual(fromCode.warning);
    expect(fromQuery.subscriptions?.active).toBe(1);
    expect(fromQuery.budgets?.housesWithMonthlyBudget).toBe(1);
    expect(fromQuery.warning?.housesRestrictedToActive).toBe(1);
  });

  it("piano e cambio (ADR-135): escono solo il PREZZO e il tasso, senza codice né etichetta, e danno gli stessi numeri del codice", async () => {
    const code = "piano-riservato-xyz";
    const label = "Piano di Mario Rossi, via Garibaldi 5";
    await owner.insert(subscriptionPlans).values({ code, label, monthlyPriceEur: "30.00" });
    await owner.update(accounts).set({ subscriptionStatus: "active", subscriptionPlan: code }).where(eq(accounts.id, casaA.id));
    // due tassi: il cambio si converte giorno per giorno (ADR-136)
    await owner.insert(exchangeRates).values([
      { eurPerUsd: "0.400000", rateDate: "2026-10-31", source: "ecb" },
      { eurPerUsd: "0.500000", rateDate: "2026-11-30", source: "manual" },
    ]);
    // ADR-136: una ricevuta e uno storno registrati dall'operatore per novembre, con un riferimento che NON deve uscire
    await owner.insert(subscriptionReceipts).values([
      { accountId: casaA.id, periodMonth: "2026-11", kind: "receipt", amountEur: "30.00", receivedOn: "2026-11-20", documentRef: "FATT-RISERVATA-99" },
      { accountId: casaA.id, periodMonth: "2026-11", kind: "reversal", amountEur: "10.00", receivedOn: "2026-11-25", documentRef: "STORNO-RISERVATO-7" },
    ]);

    const raw = await run(owner);
    const text = JSON.stringify(raw);
    expect(text).not.toContain(code);
    expect(text).not.toContain("Rossi");
    expect(text).not.toContain("RISERVAT");
    expect(text).not.toContain("2026-11-20"); // nemmeno il giorno esatto della ricevuta: solo il totale del mese
    for (const id of [casaA.id, casaB.id]) expect(text).not.toContain(id);

    const aggregates = aggregatesSchema.parse(raw);
    expect(aggregates.rates).toEqual([
      { eurPerUsd: 0.4, rateDate: "2026-10-31", source: "ecb" },
      { eurPerUsd: 0.5, rateDate: "2026-11-30", source: "manual" },
    ]);
    expect(aggregates.receipts).toEqual([
      { accountId: expect.stringMatching(/^a\d+$/) as string, periodMonth: "2026-11", kind: "receipt", amountEur: 30 },
      { accountId: expect.stringMatching(/^a\d+$/) as string, periodMonth: "2026-11", kind: "reversal", amountEur: 10 },
    ]);
    expect(aggregates.houseConfigs?.filter((entry) => entry.planPriceEur === 30)).toHaveLength(1);

    const shared = { today: aggregates.today, months: aggregates.months };
    const fromQuery = buildNumbers(toInstallation(aggregates), { ...options, ...shared });
    const fromCode = buildNumbers(await collectInstallation(owner, windowStart(aggregates.today, aggregates.months)), { ...options, ...shared });
    expect(fromQuery.commercial).toEqual(fromCode.commercial);
    // la casa A ha speso 0,40 $ il 2 novembre (il mese completo che precede «oggi» del test), convertiti con il tasso in
    // vigore quel giorno (quello del 31 ottobre): ricavo atteso 30 €, incassato 30 − 10 = 20 € (ricevuta meno storno)
    expect(fromQuery.commercial).toMatchObject({ computed: true, month: "2026-11", housesActive: 1, expectedRevenueEur: 30, collectedEur: 20 });
    expect(renderCfo(fromQuery)).toContain("non è verificato da una banca o da un fornitore");
  });

  it("sotto ugo_app dichiara di non essere l'owner, così il file esce «non misurato»", async () => {
    const aggregates = aggregatesSchema.parse(await run(appDb));
    expect(aggregates.connectionIsOwner).toBe(false);
    expect(aggregates.rows).toHaveLength(0);
    expect(buildNumbers(toInstallation(aggregates), { ...options, today: aggregates.today, months: aggregates.months }).measured).toBe(false);
  });
});
