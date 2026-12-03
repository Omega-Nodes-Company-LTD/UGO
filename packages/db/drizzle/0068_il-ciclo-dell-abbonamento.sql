CREATE TABLE "payment_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_event_id" text NOT NULL,
	"type" text NOT NULL,
	"account_id" uuid,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_events_type" CHECK ("payment_events"."type" in ('paid', 'payment_failed', 'canceled', 'refunded')),
	CONSTRAINT "payment_events_ref" CHECK ("payment_events"."provider_event_id" ~ '^[A-Za-z0-9_.:/-]{1,120}$')
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "trial_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "trial_ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "first_paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "paid_through" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "cancel_at_period_end" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "withdrawn_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_events_event_uq" ON "payment_events" USING btree ("provider_event_id");--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_trial_order" CHECK ("accounts"."trial_ends_at" is null or ("accounts"."trial_started_at" is not null and "accounts"."trial_ends_at" > "accounts"."trial_started_at"));--> statement-breakpoint
-- ADR-139, il registro degli eventi di pagamento. SCRITTO A MANO in coda, come la `0065`: drizzle-kit non modella le politiche.
--
-- Ha `account_id`, ma NON è un dato della casa: è la contabilità dell'installazione su quella casa, e il proprietario non deve
-- vederla. La politica non è «la mia casa» ma il contesto dell'operatore (`app.operator`, dichiarato da `withOperator` o da
-- `inHouseAsOperator`). Il proprietario della tabella — la connessione di `ugo cost-report` e dei backup — non è soggetto alle politiche.
DO $$
BEGIN
  EXECUTE 'ALTER TABLE payment_events ENABLE ROW LEVEL SECURITY';
  EXECUTE 'DROP POLICY IF EXISTS payment_events_operator ON payment_events';
  EXECUTE 'CREATE POLICY payment_events_operator ON payment_events'
    ' USING (current_setting(''app.operator'', true) = ''on'')'
    ' WITH CHECK (current_setting(''app.operator'', true) = ''on'')';
END
$$;--> statement-breakpoint
-- Solo inserimenti: un evento già visto non si riscrive né si cancella (è ciò che lo rende idempotente).
REVOKE UPDATE, DELETE ON payment_events FROM ugo_app;
