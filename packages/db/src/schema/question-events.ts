import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { accountId } from "./accounts.js";
import { customers } from "./customers.js";

/**
 * Il registro delle domande di un cliente in «modalità impresa» (UGOMKT-23, ADR-143). Una riga per domanda, **senza
 * testo**: né la domanda né la risposta, solo l'esito. È ciò che permette il resoconto mensile senza tenere contenuti, e
 * che permette di contare una domanda fermata dalla guardia sanitaria **senza averne salvato il testo** (regola 6).
 */
export const customerQuestionEvents = pgTable(
  "customer_question_events",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    accountId: accountId(),
    customerId: uuid("customer_id").notNull(),
    /** `YYYY-MM` nel fuso della casa, calcolato alla scrittura (un cambio di fuso non riscrive la storia) */
    month: text("month").notNull(),
    outcome: text("outcome").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("customer_question_events_customer_month_idx").on(table.customerId, table.month),
    foreignKey({
      columns: [table.accountId, table.customerId],
      foreignColumns: [customers.accountId, customers.id],
      name: "customer_question_events_account_customer_fk",
    }).onDelete("cascade"),
    check(
      "customer_question_events_outcome",
      sql`${table.outcome} in ('answered', 'handed-to-person', 'blocked-sensitive')`,
    ),
  ],
);

/**
 * Il resoconto di un mese, **solo aggregati** (mai testo, mai id di persone). Una riga per cliente e mese: rigenerarla è
 * idempotente (`on conflict do update`), perché un mese chiuso non cambia ma un errore di calcolo va correggibile.
 */
export const monthlyReports = pgTable(
  "monthly_reports",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    accountId: accountId(),
    customerId: uuid("customer_id").notNull(),
    month: text("month").notNull(),
    received: integer("received").notNull(),
    closedAlone: integer("closed_alone").notNull(),
    answeredThenTicket: integer("answered_then_ticket").notNull(),
    handedToPerson: integer("handed_to_person").notNull(),
    blockedSensitive: integer("blocked_sensitive").notNull(),
    generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("monthly_reports_customer_month_uq").on(table.customerId, table.month),
    foreignKey({
      columns: [table.accountId, table.customerId],
      foreignColumns: [customers.accountId, customers.id],
      name: "monthly_reports_account_customer_fk",
    }).onDelete("cascade"),
  ],
);
