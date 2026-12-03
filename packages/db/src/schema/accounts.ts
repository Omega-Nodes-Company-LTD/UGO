import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { subscriptionPlans } from "./commercial.js";
import { bytea } from "./types.js";

/**
 * The tenant (ADR-019): one house, one family, one piggy bank, one data key.
 *
 * Why not the gosino itself: ADR-014 promises that two exemplars in the same
 * house may disagree about the same person — which requires the *being* to be
 * shared and only the *bond* to differ. A scope narrower than the house makes
 * that promise unkeepable, and an integration test says so out loud.
 *
 * So the house holds the pack, the exemplars and the money; the gosino holds
 * the character, the memories and the mood.
 */
export const accounts = pgTable(
  "accounts",
  {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  /** stable, human-typeable handle — used in URLs, logs and the panel */
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  /**
   * ADR-061: la natura del tenant — una casa (PET, ricordi, affetto) o
   * un'azienda (reception, clienti, ticket). Il nome tecnico `accounts`
   * resta; la lingua cambia dove la vedono le persone. Oggi descrive, non
   * vieta: è il posto dove il futuro gating vive, non un regolamento
   * retroattivo. `text` + check, non enum Postgres (la trappola di
   * drizzle-kit che non genera CREATE TYPE è già stata pagata due volte).
   */
  kind: text("kind").notNull().default("home"),
  /** the house's own clock and language: two families, two answers */
  timezone: text("timezone").notNull().default("Europe/Rome"),
  locale: text("locale").notNull().default("it-IT"),
  /** null falls back to the process-wide default */
  dailyBudgetUsd: numeric("daily_budget_usd", { precision: 10, scale: 4 }),
  /**
   * Il metabolismo (ADR-072): ogni esemplare ha un salvadanaio suo, e a saldo
   * esaurito ha fame. **Spento per default, e apposta**: acceso d'ufficio,
   * ogni installazione esistente si sveglierebbe con le creature affamate
   * dopo un aggiornamento — la sorpresa che la visione vieta. Il tetto della
   * casa resta comunque il muro esterno: la fame stringe, non allarga.
   */
  metabolism: boolean("metabolism").notNull().default(false),
  /**
   * ADR-104 — l'iniziativa (ADR-027), **di questa casa e scritta**.
   *
   * Viveva in un campo di un oggetto in RAM: si spegneva dal pannello e
   * tornava accesa al riavvio, e — da quando le case sono più di una — la
   * spegneva **per tutte**, perché l'oggetto era uno per processo. Due
   * difetti con la stessa causa: uno stato della casa tenuto fuori dalla
   * casa.
   *
   * `null` non è «spento»: è «non deciso qui», e lascia l'ultima parola a
   * `UGO_INITIATIVE`. È la differenza fra una casa che non si è mai espressa
   * e una che ha detto di no, e serve perché il default d'ambiente resti
   * governabile dal server senza sovrascrivere una scelta.
   */
  initiative: boolean("initiative"),
  /**
   * ADR-081 — le due autorizzazioni della specie, e sono due cose diverse.
   *
   * `is_foundry`: questa casa può **coniare capostipiti**, cioè far esistere un
   * gosino che non è nato da nessuno. È l'allevamento fondatore, e per
   * costruzione ce n'è uno solo per installazione: la casa più vecchia, quella
   * che c'era prima delle altre.
   *
   * `can_breed`: questa casa può **far nascere cucciolate**. Non è la stessa
   * cosa — un allevamento autorizzato alleva ma non conia, e una famiglia non
   * fa né l'uno né l'altro: adotta.
   *
   * Tutte e due `false` di default, che è ciò che deve essere una casa nuova.
   * Se un giorno una casa può fare tutto per svista, la specie diventa una
   * funzione di chi ha accesso al pannello.
   */
  isFoundry: boolean("is_foundry").notNull().default(false),
  canBreed: boolean("can_breed").notNull().default(false),
  /**
   * Dove sta questa casa, per il cielo del recinto (gruppo 12).
   *
   * Stava in `UGO_HOME_LAT`/`UGO_HOME_LON`, cioè nell'ambiente del PROCESSO —
   * il che vuol dire un server per famiglia, che è esattamente ciò che ADR-019
   * esiste per non fare. Il tempo che fa è della casa come il fuso e la
   * lingua, e sta sulla riga della casa.
   *
   * `place` è come l'ha scritto una persona («Torino», «Via Roma 1, Milano»):
   * si tiene per poterlo rimostrare nel pannello, perché due coordinate non
   * dicono a nessuno se ha scelto il posto giusto.
   */
  /**
   * ADR-122: per quante ore questa casa tiene le foto. `0` = non si tengono,
   * ed è il default — l'album non si accende da solo.
   *
   * **Prima retention per-account del progetto**: le altre quattro (impronte
   * ignote, audit, audio, backup) sono costanti di codice o env di processo,
   * cioè decisioni nostre. Questa è una decisione della famiglia, e sta dove
   * stanno le sue: sulla riga della casa, come il fuso e il posto.
   */
  photoRetentionHours: integer("photo_retention_hours").notNull().default(0),
  /**
   * UGOMKT-7: lo stato dell'abbonamento di questa casa. **Configurazione amministrativa, non
   * prova di pagamento**: nessun pagamento è implementato, e `active` non vuol dire «pagato».
   * Lo cambia solo l'operatore dell'installazione; non si deduce mai da uso o costo, ed è
   * indipendente dal budget. `none` per default: ogni installazione esistente resta com'era.
   */
  subscriptionStatus: text("subscription_status").notNull().default("none"),
  /** ADR-135: il piano è una chiave del listino (`subscription_plans`), non più testo libero */
  subscriptionPlan: text("subscription_plan").references(() => subscriptionPlans.code, {
    onUpdate: "cascade",
    onDelete: "restrict",
  }),
  /**
   * UGOMKT-7: budget MENSILE della casa, in dollari. `null` = nessun budget mensile = nessun
   * avviso di esaurimento. **Solo avvisa, non ferma niente**: l'unico tetto che blocca le
   * chiamate resta `dailyBudgetUsd`.
   */
  monthlyBudgetUsd: numeric("monthly_budget_usd", { precision: 10, scale: 4 }),
  /** UGOMKT-7: avvisi di costo di questa casa. `null` = non deciso qui, vale il default (acceso) */
  warningEnabled: boolean("warning_enabled"),
  /** `all_installations` (default) o `active_subscriptions`; `null` = il default */
  warningScope: text("warning_scope"),
  /** soglia in giorni; `null` = il default d'ambiente (`UGO_CAP_ALERT_DAYS`, 3) */
  warningDays: integer("warning_days"),
  /**
   * ADR-139: il ciclo dell'abbonamento. Sono fatti che arrivano da chi incassa (o dal titolare che
   * apre la prova), mai dedotti da uso o costo. `null` = non è mai successo.
   *
   * La prova non vuole una carta: `trial_ends_at` è il suo unico orologio, e scaduta passa a
   * `suspended` quando qualcuno guarda (come le prenotazioni, ADR-084 §2): nessun battito.
   */
  trialStartedAt: timestamp("trial_started_at", { withTimezone: true }),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
  /** il primo pagamento: da qui contano i giorni del recesso */
  firstPaidAt: timestamp("first_paid_at", { withTimezone: true }),
  /** la fine del periodo pagato: il giorno del prossimo rinnovo */
  paidThrough: timestamp("paid_through", { withTimezone: true }),
  /** disdetta chiesta: resta `active` fino a `paid_through`, poi non rinnova */
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  /** recesso esercitato: il rimborso è di chi incassa, e lo storno si registra quando avviene */
  withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
  /**
   * ADR-139: il promemoria di rinnovo. È il `paid_through` per cui il promemoria è già stato scritto: uguale a
   * `paid_through` = già detto per questo periodo; diverso o `null` = ancora da dire. Così si dice **una volta per
   * periodo pagato** (anche con più esemplari che si collegano insieme: la rivendicazione è un UPDATE atomico) e un
   * rinnovo nuovo, che sposta `paid_through`, riapre il promemoria da solo.
   */
  renewalRemindedFor: timestamp("renewal_reminded_for", { withTimezone: true }),
  /**
   * Questo commento è la prova (con la sua assenza) che ADR-113 è qui: le
   * colonne `lat`/`lon`/`place` NON stanno più su `accounts` — sono nella
   * tabella `places`. La migrazione `0056_i-luoghi-dell-account` le ha
   * spostate e droppate; chi le ri-aggiunge qui sta ricreando due verità
   * sulla stessa cosa.
   */
  /**
   * This house's data key (DEK), AES-256-GCM-wrapped with the master key in
   * UGO_DATA_KEY. Destroying this column erases the family beyond recovery —
   * which is what makes erasure demonstrable rather than merely careful.
   */
  wrappedDataKey: bytea("wrapped_data_key"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (table) => [
    // ADR-122: cinque scalini o zero, e il database è dove diventa vero
    check(
      "accounts_photo_retention_steps",
      sql`${table.photoRetentionHours} in (0, 6, 12, 24, 48, 72)`,
    ),
    check("accounts_kind", sql`${table.kind} in ('home', 'business')`),
    check(
      "accounts_subscription_status",
      sql`${table.subscriptionStatus} in ('none', 'trial', 'active', 'suspended', 'cancelled')`,
    ),
    check(
      "accounts_warning_scope",
      sql`${table.warningScope} is null or ${table.warningScope} in ('all_installations', 'active_subscriptions')`,
    ),
    check(
      "accounts_warning_days",
      sql`${table.warningDays} is null or ${table.warningDays} between 1 and 31`,
    ),
    check(
      "accounts_trial_order",
      sql`${table.trialEndsAt} is null or (${table.trialStartedAt} is not null and ${table.trialEndsAt} > ${table.trialStartedAt})`,
    ),
    check(
      "accounts_monthly_budget",
      sql`${table.monthlyBudgetUsd} is null or ${table.monthlyBudgetUsd} >= 0`,
    ),
  ],
);

/** The bootstrap house, seeded alongside `ugo-prime` (ADR-015, ADR-019). */
export const PRIME_ACCOUNT_ID = "00000000-0000-4000-8000-000000000002";

/**
 * The `account_id` column every tenant-scoped table carries.
 *
 * The two-function shape exists to keep the column's *type*. Annotated
 * `PgColumnBuilderBase` — as this was — every table built with the helper got a
 * `account_id` of type `unknown`, so `eq(beings.accountId, x)` compiled
 * against anything and a missing tenant filter was invisible to the compiler.
 * That is a fair part of why ADR-019 phase 1 shipped with the columns in place
 * and almost nothing filtering on them. The inner function keeps the precise
 * builder type; the outer one satisfies `explicit-module-boundary-types`
 * without throwing it away.
 */
function buildAccountId() {
  // ADR-048 tempo 2: niente `.default()`. Finché c'era, una scrittura che
  // dimenticava lo scope finiva nella casa seminata **invece di fallire** —
  // silenziosamente, e nella casa sbagliata. Ora il tipo la rifiuta a
  // compilazione e Postgres a runtime.
  return uuid("account_id")
    .notNull()
    .references(() => accounts.id);
}

export function accountId(): ReturnType<typeof buildAccountId> {
  return buildAccountId();
}
