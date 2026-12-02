import { sql } from "drizzle-orm";
import { boolean, check, date, index, numeric, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Il listino e il cambio (UGOMKT-7, ADR-135): tabelle **di installazione**, non di casa.
 *
 * Nessuna delle due ha `account_id`: un piano è lo stesso per tutte le case, e il tasso di cambio è uno per
 * l'installazione. Per questo non bastano le politiche per casa: `ugo_app` eredita i privilegi DML di tutte le
 * tabelle (migrazione 0013), e senza un muro una transazione di UNA casa potrebbe leggere il listino. La
 * migrazione abilita la RLS con una politica che lascia passare solo il contesto dell'**operatore**
 * (`app.operator`, che imposta soltanto `withOperator`, dopo aver verificato il token).
 *
 * Il prezzo è **IVA esclusa**, in euro, **per casa e per mese** (un abbonamento = una casa = un prezzo).
 * Un valore non è mai inventato: le tabelle partono **vuote**, e le riempie l'operatore.
 */
export const subscriptionPlans = pgTable(
  "subscription_plans",
  {
    /** l'identificativo corto che l'operatore sceglie (`base`, `famiglia`…): chiave, non testo libero */
    code: text("code").primaryKey(),
    label: text("label").notNull(),
    /** euro al mese, IVA esclusa */
    monthlyPriceEur: numeric("monthly_price_eur", { precision: 10, scale: 2 }).notNull(),
    /** un piano non si cancella (le case lo referenziano): si disattiva e non si offre più */
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("subscription_plans_code", sql`${table.code} ~ '^[a-z0-9][a-z0-9_-]{0,39}$'`),
    check("subscription_plans_label", sql`length(${table.label}) between 1 and 80`),
    check("subscription_plans_price", sql`${table.monthlyPriceEur} > 0`),
  ],
);

/**
 * Quanti euro per 1 dollaro, con il giorno a cui si riferisce e da dove viene. **Solo inserimenti**: la storia
 * dei tassi resta, e «l'ultimo» è quello con `rate_date` più recente (a parità, l'inserito dopo): correggere
 * un tasso è inserirne un altro, non riscrivere il vecchio.
 * `ecb` = tasso di riferimento della BCE; `manual` = lo ha scritto l'operatore.
 */
export const exchangeRates = pgTable(
  "exchange_rates",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    eurPerUsd: numeric("eur_per_usd", { precision: 12, scale: 6 }).notNull(),
    rateDate: date("rate_date").notNull(),
    source: text("source").notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("exchange_rates_rate", sql`${table.eurPerUsd} > 0`),
    check("exchange_rates_source", sql`${table.source} in ('ecb', 'manual')`),
    // «l'ultimo» si legge per data e poi per inserimento: serve un indice, non un vincolo di unicità (una
    // correzione dello stesso giorno è un'altra riga, e la storia resta)
    index("exchange_rates_latest_idx").on(table.rateDate, table.fetchedAt),
  ],
);
