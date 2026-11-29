import { randomBytes } from "node:crypto";
import type { StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import {
  createDbClient,
  desires,
  events,
  messages,
  runMigrations,
  unknownPrints,
  type DbClient,
} from "@ugo/db";
import { startPostgres } from "@ugo/factories";
import { encryptText } from "@ugo/shared";
import { count, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAccountWithFounder } from "../../src/services/accountService.js";

/**
 * La prova a secco del «buttare la creatura di prova» (UGOMKT-11, scheda di osservazione §7,
 * cancello 6), su Postgres vero.
 *
 * Il problema: alle sessioni con persone esterne si promette «cancelliamo tutto». Il pulsante
 * «dimentica» (`ForgetService`) cancella un *essere* e il suo nome dalla biografia: una persona
 * di passaggio che ha solo parlato con la creatura non lo è, e i suoi messaggi restano. Cosa
 * basta davvero? Questa prova NON aggiunge una funzione di produzione (nessuna rotta, nessun
 * comando: una creatura non si cancella dal pannello, regola 14): scrive, qui, **la procedura
 * candidata** e misura se basta.
 *
 * Quello che ha mostrato, ed è il motivo del test:
 *   - un conteggio per `gosino_id` NON basta: `unknown_prints` (le impronte di volti ignoti) è
 *     indicizzata per **casa** (`account_id`), non per creatura. Buttare «la creatura» lascerebbe
 *     il volto di chi è passato;
 *   - quindi la unità da buttare è **la casa di prova** (account + creature), una per persona, e
 *     si spazza ogni tabella che ha `gosino_id` o `account_id`, scoperte da `information_schema`:
 *     una tabella nuova non può essere dimenticata in silenzio;
 *   - le chiavi esterne impongono un ordine: si riprova finché ogni tabella si svuota.
 *
 * Limiti, scritti: non toccano il bucket degli audio e delle foto, i backup, i log né i
 * fornitori (OpenRouter, OpenAI, ElevenLabs, Resend). Un'istanza di prova che si butta intera
 * (volume del database e backup compresi) resta la garanzia più forte.
 */

const MASTER_KEY = randomBytes(32);
const DATA_KEY = randomBytes(32);

interface Tenant {
  accountId: string;
  gosinoId: string;
}

let container: StartedPostgreSqlContainer;
let db: DbClient;

async function newTenant(slug: string): Promise<Tenant> {
  const created = await createAccountWithFounder(db, MASTER_KEY, { slug, name: slug, gosinoName: "Ugo" });
  return { accountId: created.accountId, gosinoId: created.gosinoId };
}

/** Una sessione tipica: la persona parla, la creatura saluta e desidera, un volto ignoto passa. */
async function runSession(tenant: Tenant, said: string): Promise<void> {
  await db.insert(messages).values({
    gosinoId: tenant.gosinoId,
    channel: "home",
    role: "user",
    text: encryptText(said, DATA_KEY),
  });
  await db.insert(events).values({ gosinoId: tenant.gosinoId, source: "system", type: "first_meeting", payload: {} });
  await db.insert(desires).values({ gosinoId: tenant.gosinoId, text: `Chiedere di: ${said}` });
  await db.insert(unknownPrints).values({
    accountId: tenant.accountId,
    modality: "face",
    model: "test",
    dimensions: 4,
    payload: Buffer.from("impronta-cifrata"),
  });
}

interface Keyed {
  table: string;
  column: "gosino_id" | "account_id";
}

/** Ogni tabella con una colonna che dice «di chi è la riga». Si scopre, non si elenca a mano. */
async function keyedTables(): Promise<Keyed[]> {
  const rows = await db.execute<{ table_name: string; column_name: "gosino_id" | "account_id" }>(sql`
    select c.table_name, c.column_name
      from information_schema.columns c
      join information_schema.tables t
        on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
     where c.table_schema = 'public' and c.column_name in ('gosino_id', 'account_id')
     order by c.table_name, c.column_name`);
  return rows.map((row) => ({ table: row.table_name, column: row.column_name }));
}

async function rowsLeft(tenant: Tenant): Promise<Record<string, number>> {
  const left: Record<string, number> = {};
  for (const { table, column } of await keyedTables()) {
    const id = column === "gosino_id" ? tenant.gosinoId : tenant.accountId;
    const [row] = await db.execute<{ n: string }>(
      sql.raw(`select count(*)::text as n from "${table}" where "${column}" = '${id}'`),
    );
    const n = Number(row?.n ?? 0);
    if (n > 0) left[`${table}.${column}`] = n;
  }
  return left;
}

/**
 * La procedura candidata: spazza ogni tabella per `gosino_id` e per `account_id`, riprovando
 * quando una chiave esterna lo impedisce, poi la creatura e la casa. Ritorna i passaggi fatti.
 */
async function discard(tenant: Tenant): Promise<number> {
  const keyed = await keyedTables();
  let pending = keyed.filter((item) => item.table !== "gosini" && item.table !== "accounts");
  let passes = 0;
  while (pending.length > 0 && passes < 10) {
    passes += 1;
    const stuck: Keyed[] = [];
    for (const item of pending) {
      const id = item.column === "gosino_id" ? tenant.gosinoId : tenant.accountId;
      try {
        await db.execute(sql.raw(`delete from "${item.table}" where "${item.column}" = '${id}'`));
      } catch {
        stuck.push(item); // una chiave esterna: si riprova dopo che le altre si sono svuotate
      }
    }
    pending = stuck;
  }
  expect(pending, "tabelle che non si riescono a svuotare").toEqual([]);
  await db.execute(sql.raw(`delete from "gosini" where "id" = '${tenant.gosinoId}'`));
  await db.execute(sql.raw(`delete from "accounts" where "id" = '${tenant.accountId}'`));
  return passes;
}

beforeAll(async () => {
  const started = await startPostgres();
  container = started.container;
  await runMigrations(started.url);
  db = createDbClient(started.url);
}, 180_000);

afterAll(async () => {
  await db.$client.end();
  await container.stop();
});

describe("buttare la casa di prova (prova a secco)", () => {
  it("le impronte di volti ignoti sono per CASA, non per creatura: un conteggio per gosino_id le perderebbe", async () => {
    const tables = await keyedTables();
    const prints = tables.filter((item) => item.table === "unknown_prints").map((item) => item.column);
    expect(prints).toContain("account_id");
    expect(prints).not.toContain("gosino_id");
  });

  it("dopo la sessione la casa ha righe in più tabelle; dopo la procedura non ne resta nessuna", async () => {
    const guest = await newTenant("prova-p1");
    await runSession(guest, "Mi chiamo Giulia e oggi ho traslocato");

    const before = await rowsLeft(guest);
    // la sessione ha lasciato roba leggibile in almeno queste tabelle
    expect(Object.keys(before)).toEqual(
      expect.arrayContaining(["messages.gosino_id", "events.gosino_id", "desires.gosino_id", "unknown_prints.account_id"]),
    );

    const passes = await discard(guest);

    expect(await rowsLeft(guest)).toEqual({});
    const [gone] = await db.select({ n: count() }).from(messages).where(eq(messages.gosinoId, guest.gosinoId));
    expect(gone?.n).toBe(0);
    // ha dovuto riprovare? Non è un errore: è il motivo per cui l'ordine non si scrive a mano
    expect(passes).toBeGreaterThanOrEqual(1);
  });

  it("un'altra casa, con la sua sessione, non perde niente: il raggio dell'operazione è la casa", async () => {
    const guest = await newTenant("prova-p2");
    const neighbour = await newTenant("prova-vicina");
    await runSession(guest, "Sono Paolo, ho portato mia figlia dal dentista");
    await runSession(neighbour, "Sono Sara, ho corso una mezza maratona");
    const neighbourBefore = await rowsLeft(neighbour);

    await discard(guest);

    expect(await rowsLeft(guest)).toEqual({});
    expect(await rowsLeft(neighbour)).toEqual(neighbourBefore);
  });
});
