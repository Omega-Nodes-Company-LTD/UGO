import { parseArgs } from "node:util";
import { createDbClient, accounts, type DbClient } from "@ugo/db";
import { OpenRouterEmbeddingsClient } from "@ugo/memory";
import { EnvValidationError, parseDataKey, parseEnv } from "@ugo/shared";
import { eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { ExportService } from "./services/privacy/exportService.js";
import { createAuditLog } from "./services/auditLog.js";
import { createAccount, AccountSlugTakenError } from "./services/accountService.js";
import { ForgetService, BeingNotFoundError } from "./services/privacy/forgetService.js";
import { plainTextMemories } from "./services/privacy/plainTextMemories.js";
import { runCfo, runCostReport, runCostReportFromFile } from "./cli/costCommands.js";

/**
 * `ugo` operator CLI (PROGETTO §7): data-subject rights that must be
 * available without going through the HTTP surface.
 *   pnpm --filter soul ugo forget --being <uuid> --yes
 *   pnpm --filter soul ugo export > anima.json
 *
 * ADR-019 phase 2: both commands work on one house. `--account` is optional only
 * while there is a single family on the install; with a neighbourhood it
 * becomes mandatory, because "all of them" is never what an operator means
 * when exporting or erasing.
 */

const cliEnvSchema = z.object({
  DATABASE_URL: z.url(),
  UGO_DATA_KEY: z.string().min(1),
  // ADR-131: gli embedding passano da OpenRouter; senza chiave l'oblio cancella
  // lo stesso, ma non ricalcola i vettori delle memorie anonimizzate
  OPENROUTER_API_KEY: z.preprocess(
    (value) => (typeof value === "string" ? value.trim() || undefined : value),
    z.string().optional(),
  ),
  OPENROUTER_EMBED_MODEL: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(1).optional(),
  ),
});

const USAGE = `uso:
  ugo forget --being <uuid> --yes [--account <slug|uuid>]
                               anonimizza irreversibilmente un essere del branco
  ugo export [--account <slug|uuid>]
                               esporta i dati di un account in JSON (stdout)

  ugo ricordi in-chiaro [--account <slug|uuid>]
                               rimette in chiaro i ricordi scritti cifrati prima
                               di ADR-091 (lascito, lezioni, dote): finché sono
                               cifrati non si ripescano e l'oblio non li redige

  ugo account nuovo --slug <slug> --nome "<nome>" [--tz <fuso>] [--locale <it-IT>]
                 [--gosino <nome>] [--archetipo <nome>] [--tipo famiglia|azienda]
                 [--fonderia] [--allevamento]
                               fa nascere un'organizzazione: chiave dati, primo
                               gosino, genoma e token del proprietario

  ugo cost-report --reale [--mesi 6]
                               il costo reale per gosino dell'installazione intera,
                               letto da budget_ledger (JSON su stdout: redirigi in
                               docs/finance/numbers.json). Vuole la connessione
                               dell'owner del database; --reale attesta che il
                               database è quello di un'istanza vera, senza cui il
                               file dice «non misurato» e il CFO non lo legge
  ugo cost-report --reale --aggregati <file>
                               lo stesso, ma dall'uscita di docs/finance/aggregati.sql
                               (una query di sola lettura eseguita sull'istanza vera):
                               non tocca nessun database. Servono le stesse variabili
                               d'ambiente (modelli, tetto) dell'istanza che l'ha prodotta
  --prezzi <file>              (cost-report) prezzo e cambio per il margine; se manca
                               si usa docs/finance/pricing.json, se esiste. Un file
                               presente ma non valido ferma il comando
  ugo cfo --numeri <file>      il riepilogo del CFO da numbers.json (Markdown su
                               stdout). Si rifiuta se i numeri non sono misurati

  --account   slug o uuid dell'account. Obbligatorio se ce n'è più di uno.`;

/** Resolves `--account` to one account, or explains why it cannot. */
async function resolveAccount(db: DbClient, requested: string | undefined): Promise<string> {
  if (requested !== undefined) {
    const [row] = await db
      .select({ id: accounts.id, slug: accounts.slug })
      .from(accounts)
      .where(or(eq(accounts.slug, requested), eq(accounts.id, requested)));
    if (row === undefined) throw new Error(`account "${requested}" non trovato`);
    return row.id;
  }
  const open = await db
    .select({ id: accounts.id, slug: accounts.slug })
    .from(accounts)
    .where(isNull(accounts.closedAt))
    .limit(2);
  const only = open[0];
  if (open.length === 1 && only !== undefined) return only.id;
  if (open.length === 0) throw new Error("nessun account: esegui le migrazioni");
  throw new Error("ci sono più account: indica --account <slug|uuid>");
}

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      being: { type: "string" },
      account: { type: "string" },
      slug: { type: "string" },
      nome: { type: "string" },
      tz: { type: "string" },
      locale: { type: "string" },
      gosino: { type: "string" },
      archetipo: { type: "string" },
      tipo: { type: "string" },
      // ADR-081: chi conia capostipiti, e chi può allevare
      fonderia: { type: "boolean", default: false },
      allevamento: { type: "boolean", default: false },
      yes: { type: "boolean", default: false },
      // UGOMKT-7
      reale: { type: "boolean", default: false },
      mesi: { type: "string" },
      numeri: { type: "string" },
      aggregati: { type: "string" },
      prezzi: { type: "string" },
    },
  });
  const command = positionals[0];
  // il CFO legge un file: niente ambiente, niente database
  if (command === "cfo") return runCfo(values.numeri);
  // dagli aggregati di docs/finance/aggregati.sql: nessun database da raggiungere
  if (command === "cost-report" && values.aggregati !== undefined) {
    return runCostReportFromFile(values.aggregati, { reale: values.reale, mesi: values.mesi, prezzi: values.prezzi });
  }

  let env;
  try {
    env = parseEnv(cliEnvSchema);
  } catch (error) {
    console.error(error instanceof EnvValidationError ? error.message : error);
    return 1;
  }
  const db = createDbClient(env.DATABASE_URL);
  const dataKey = parseDataKey(env.UGO_DATA_KEY);

  try {
    if (command === "cost-report") {
      return await runCostReport(db, { reale: values.reale, mesi: values.mesi, prezzi: values.prezzi });
    }
    if (command === "forget") {
      if (values.being === undefined) {
        console.error("errore: --being <uuid> è obbligatorio\n" + USAGE);
        return 1;
      }
      if (!values.yes) {
        // irreversible by design: make the operator say so out loud
        console.error("errore: l'oblio è irreversibile — ripeti con --yes per confermare");
        return 1;
      }
      const accountId = await resolveAccount(db, values.account);
      const embedder =
        env.OPENROUTER_API_KEY !== undefined
          ? new OpenRouterEmbeddingsClient({
              db,
              apiKey: env.OPENROUTER_API_KEY,
              ...(env.OPENROUTER_EMBED_MODEL !== undefined && { model: env.OPENROUTER_EMBED_MODEL }),
              accountId,
            })
          : undefined;
      const report = await new ForgetService({
        db,
        dataKey,
        ...(embedder !== undefined && { embedder }),
      }).forgetBeing(values.being, accountId);
      // ADR-049: la riga vale anche da qui. Anzi soprattutto: dalla CLI non
      // c'e' nessun token, quindi `token_id` e `role` restano nulli — e
      // «qualcuno con una shell sul server» e' un'informazione, non un vuoto.
      await createAuditLog(db).record({
        verb: "forget",
        outcome: "ok",
        accountId,
        resourceType: "being",
        resourceId: values.being,
      });
      if (embedder === undefined) {
        console.error("attenzione: OPENROUTER_API_KEY assente — memorie non re-embeddate");
      }
      console.log(JSON.stringify({ forget_report: report }, null, 2));
      return 0;
    }
    if (command === "export") {
      const accountId = await resolveAccount(db, values.account);
      const bundle = await new ExportService(db, dataKey).exportAll(accountId);
      await createAuditLog(db).record({
        verb: "export",
        outcome: "ok",
        accountId,
        resourceType: "account",
        resourceId: accountId,
      });
      console.log(JSON.stringify(bundle, null, 2));
      return 0;
    }
    if (command === "ricordi" && positionals[1] === "in-chiaro") {
      const accountId = await resolveAccount(db, values.account);
      const report = await plainTextMemories(db, dataKey, accountId);
      await createAuditLog(db).record({
        verb: "memories_plaintext",
        outcome: "ok",
        accountId,
        resourceType: "account",
        resourceId: accountId,
      });
      console.log(JSON.stringify({ ricordi_in_chiaro: report }, null, 2));
      return 0;
    }
    if (command === "account" && positionals[1] === "nuovo") {
      if (values.slug === undefined || values.nome === undefined) {
        console.error("errore: --slug e --nome sono obbligatori\n" + USAGE);
        return 1;
      }
      // ADR-061: famiglia o azienda, in italiano sulla riga di comando come nel
      // pannello — 'home'/'business' restano il vocabolario del database
      if (values.tipo !== undefined && values.tipo !== "famiglia" && values.tipo !== "azienda") {
        console.error('errore: --tipo accetta "famiglia" o "azienda"\n' + USAGE);
        return 1;
      }
      const born = await createAccount(db, dataKey, {
        slug: values.slug,
        name: values.nome,
        ...(values.tz !== undefined && { timezone: values.tz }),
        ...(values.locale !== undefined && { locale: values.locale }),
        ...(values.gosino !== undefined && { gosinoName: values.gosino }),
        ...(values.archetipo !== undefined && { archetype: values.archetipo }),
        ...(values.tipo !== undefined && {
          kind: values.tipo === "azienda" ? ("business" as const) : ("home" as const),
        }),
        // ADR-081: le due autorizzazioni si danno da qui, cioè da chi possiede
        // l'installazione — mai dal pannello di un account
        ...(values.fonderia && { foundry: true }),
        ...(values.allevamento && { breeder: true }),
      });
      const audit = createAuditLog(db);
      await audit.record({
        verb: "account_created",
        outcome: "ok",
        accountId: born.accountId,
        resourceType: "account",
        resourceId: born.accountId,
      });
      // del token resta scritto che ne e' stato emesso uno, e il suo id: mai il
      // segreto, che in database esiste solo come SHA-256
      await audit.record({
        verb: "token_issued",
        outcome: "ok",
        accountId: born.accountId,
        resourceType: "token",
        resourceId: born.tokenId,
      });

      // su stderr e non su stdout: stdout e' per i dati, e un token che finisce
      // dentro una pipe o un file di log e' un token da revocare
      console.error(`account "${born.slug}" creato.`);
      // ADR-082: un account nasce vuoto se non gli si conia un capostipite, e
      // dirlo è la differenza fra «ecco il tuo account» e «e adesso adotta»
      console.error(
        born.gosinoId === undefined
          ? "nessun gosino: la casa nasce vuota, e riceverà un nato (--gosino ne conia uno)."
          : `capostipite coniato: ${values.gosino ?? ""} — ${born.persona}`,
      );
      console.error("");
      console.error("Token del proprietario, mostrato UNA VOLTA SOLA:");
      console.error("");
      console.error(`  ${born.ownerToken}`);
      console.error("");
      console.error("In database c'è solo il suo SHA-256: se lo perdi, se ne emette un altro.");
      console.log(
        JSON.stringify({
          accountId: born.accountId,
          ...(born.gosinoId !== undefined && { gosinoId: born.gosinoId }),
        }),
      );
      return 0;
    }
    console.error(USAGE);
    return 1;
  } catch (error) {
    if (error instanceof AccountSlugTakenError) {
      console.error(`errore: ${error.message}`);
      return 1;
    }
    if (error instanceof BeingNotFoundError) {
      console.error(`errore: essere ${values.being ?? ""} non trovato`);
      return 1;
    }
    console.error("errore:", error instanceof Error ? error.message : error);
    return 1;
  } finally {
    await db.$client.end();
  }
}

process.exit(await main());
