CREATE TABLE "exchange_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"eur_per_usd" numeric(12, 6) NOT NULL,
	"rate_date" date NOT NULL,
	"source" text NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exchange_rates_rate" CHECK ("exchange_rates"."eur_per_usd" > 0),
	CONSTRAINT "exchange_rates_source" CHECK ("exchange_rates"."source" in ('ecb', 'manual'))
);
--> statement-breakpoint
CREATE TABLE "subscription_plans" (
	"code" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"monthly_price_eur" numeric(10, 2) NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_plans_code" CHECK ("subscription_plans"."code" ~ '^[a-z0-9][a-z0-9_-]{0,39}$'),
	CONSTRAINT "subscription_plans_label" CHECK (length("subscription_plans"."label") between 1 and 80),
	CONSTRAINT "subscription_plans_price" CHECK ("subscription_plans"."monthly_price_eur" > 0)
);
--> statement-breakpoint
CREATE INDEX "exchange_rates_latest_idx" ON "exchange_rates" USING btree ("rate_date","fetched_at");--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_subscription_plan_subscription_plans_code_fk" FOREIGN KEY ("subscription_plan") REFERENCES "public"."subscription_plans"("code") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
-- ADR-135, il muro del listino. SCRITTO A MANO in coda, come la `0062`: drizzle-kit non modella le politiche.
--
-- Il listino e il cambio sono tabelle DELL'INSTALLAZIONE (nessun account_id), quindi le politiche per casa non
-- le coprono, e `ugo_app` eredita il DML di tutte le tabelle (`0013`): senza questo muro una transazione di UNA
-- casa leggerebbe i prezzi di tutti. Passa solo il contesto dell'operatore, che dichiara `app.operator` e basta
-- (`withOperator` in `packages/db`, dopo aver verificato il token). Il proprietario della tabella — la
-- connessione di `ugo cost-report` e dei backup — non è soggetto alle politiche, come per ogni altra tabella.
DO $$
BEGIN
  EXECUTE 'ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY';
  EXECUTE 'DROP POLICY IF EXISTS subscription_plans_operator ON subscription_plans';
  EXECUTE 'CREATE POLICY subscription_plans_operator ON subscription_plans'
    ' USING (current_setting(''app.operator'', true) = ''on'')'
    ' WITH CHECK (current_setting(''app.operator'', true) = ''on'')';
  EXECUTE 'ALTER TABLE exchange_rates ENABLE ROW LEVEL SECURITY';
  EXECUTE 'DROP POLICY IF EXISTS exchange_rates_operator ON exchange_rates';
  EXECUTE 'CREATE POLICY exchange_rates_operator ON exchange_rates'
    ' USING (current_setting(''app.operator'', true) = ''on'')'
    ' WITH CHECK (current_setting(''app.operator'', true) = ''on'')';
END
$$;--> statement-breakpoint
-- Il cambio è una storia: si aggiunge, non si riscrive. Imposto, non solo non concesso (come `feedings`, `0034`).
REVOKE UPDATE, DELETE ON exchange_rates FROM ugo_app;
