import { sql } from "drizzle-orm";
import { check, date, index, numeric, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { accounts } from "./accounts.js";

/**
 * Le ricevute: ciò che l'operatore ha REGISTRATO come ricevuto da una casa (UGOMKT-7, ADR-136).
 *
 * **Incassato qui vuol dire «registrato dall'operatore»**: nessun pagamento è verificato da una banca o da un
 * fornitore (ADR-133: UGO non incassa niente), e nessun dato di carta, IBAN o persona entra in questa tabella.
 *
 *  - importo in euro, **IVA esclusa** (la stessa base del prezzo del piano);
 *  - `period_month`: il mese che i soldi coprono (non il giorno in cui sono arrivati: quello è `received_on`);
 *  - **solo inserimenti**: un errore si corregge con uno **storno** (`kind = 'reversal'`), come in contabilità, e
 *    l'incassato di un mese è ricevute − storni. `UPDATE` e `DELETE` sono revocati a `ugo_app`;
 *  - **nessun testo libero**: `document_ref` è un numero di documento (lettere, cifre, `/`, `_`, `-`), non una
 *    descrizione, perché un campo libero finirebbe per contenere un nome (minimizzazione, GDPR);
 *  - **solo l'operatore** le legge e le scrive (la RLS passa solo con `app.operator`, come il listino), anche se la
 *    tabella ha `account_id`: il proprietario di una casa non vede mai le ricevute.
 *
 * `account_id` è `on delete set null`: nessun codice cancella una casa (l'oblio è la distruzione della chiave dati),
 * ma se un giorno succede l'importo, il mese e la data restano come scrittura contabile anonima. **Per quanto tempo
 * vadano conservate lo decide il commercialista del proprietario**, non questo codice.
 */
export const subscriptionReceipts = pgTable(
  "subscription_receipts",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    periodMonth: text("period_month").notNull(),
    kind: text("kind").notNull().default("receipt"),
    /** euro, IVA esclusa; sempre positivo: il segno lo dà `kind` */
    amountEur: numeric("amount_eur", { precision: 10, scale: 2 }).notNull(),
    receivedOn: date("received_on").notNull(),
    documentRef: text("document_ref"),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("subscription_receipts_month", sql`${table.periodMonth} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    check("subscription_receipts_kind", sql`${table.kind} in ('receipt', 'reversal')`),
    check("subscription_receipts_amount", sql`${table.amountEur} > 0`),
    check("subscription_receipts_ref", sql`${table.documentRef} is null or ${table.documentRef} ~ '^[A-Za-z0-9/_-]{1,40}$'`),
    index("subscription_receipts_account_month_idx").on(table.accountId, table.periodMonth),
  ],
);
