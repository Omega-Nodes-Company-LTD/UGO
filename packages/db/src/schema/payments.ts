import { sql } from "drizzle-orm";
import { check, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { accounts } from "./accounts.js";

/**
 * Gli eventi di pagamento già visti (ADR-139): il registro che rende **idempotente** chi incassa.
 *
 * Chi incassa ripete gli eventi (una consegna fallita si riprova): senza questo registro un «pagato»
 * ripetuto scriverebbe due ricevute. L'id dell'evento è unico, e l'inserimento è la prima cosa che
 * si fa: se esiste già, l'evento è già stato applicato e non si applica due volte.
 *
 *  - **solo l'id e il tipo**: mai il corpo dell'evento, mai un importo, mai un nome (minimizzazione);
 *  - **solo inserimenti**: `UPDATE` e `DELETE` sono revocati a `ugo_app`;
 *  - **solo l'operatore** (la RLS passa solo con `app.operator`): è contabilità dell'installazione,
 *    come le ricevute (ADR-136). `account_id` è `on delete set null`.
 */
export const paymentEvents = pgTable(
  "payment_events",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    /** l'id dell'evento presso chi incassa: opaco, unico */
    providerEventId: text("provider_event_id").notNull(),
    type: text("type").notNull(),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("payment_events_event_uq").on(table.providerEventId),
    check("payment_events_type", sql`${table.type} in ('paid', 'payment_failed', 'canceled', 'refunded')`),
    check("payment_events_ref", sql`${table.providerEventId} ~ '^[A-Za-z0-9_.:/-]{1,120}$'`),
  ],
);
