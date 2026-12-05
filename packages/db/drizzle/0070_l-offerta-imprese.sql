CREATE TABLE "customer_question_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"month" text NOT NULL,
	"outcome" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_question_events_outcome" CHECK ("customer_question_events"."outcome" in ('answered', 'handed-to-person', 'blocked-sensitive'))
);
--> statement-breakpoint
CREATE TABLE "monthly_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"month" text NOT NULL,
	"received" integer NOT NULL,
	"closed_alone" integer NOT NULL,
	"answered_then_ticket" integer NOT NULL,
	"handed_to_person" integer NOT NULL,
	"blocked_sensitive" integer NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "monthly_reports_customer_month_uq" UNIQUE("customer_id","month")
);
--> statement-breakpoint
ALTER TABLE "customer_documents" ADD COLUMN "approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "answer_mode" text DEFAULT 'open' NOT NULL;--> statement-breakpoint
ALTER TABLE "customer_question_events" ADD CONSTRAINT "customer_question_events_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_question_events" ADD CONSTRAINT "customer_question_events_account_customer_fk" FOREIGN KEY ("account_id","customer_id") REFERENCES "public"."customers"("account_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monthly_reports" ADD CONSTRAINT "monthly_reports_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monthly_reports" ADD CONSTRAINT "monthly_reports_account_customer_fk" FOREIGN KEY ("account_id","customer_id") REFERENCES "public"."customers"("account_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customer_question_events_customer_month_idx" ON "customer_question_events" USING btree ("customer_id","month");--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_answer_mode" CHECK ("customers"."answer_mode" in ('open', 'approved_only'));--> statement-breakpoint

-- Il muro di casa, scritto a mano come in 0055/0062: drizzle-kit non modella politiche né GRANT.
-- Gli eventi e i resoconti di un cliente sono di UNA casa.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['customer_question_events', 'monthly_reports'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_account', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR ALL USING (account_id = ugo_current_account()) WITH CHECK (account_id = ugo_current_account())',
      t || '_account', t
    );
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ugo_app') THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO ugo_app', t);
    END IF;
  END LOOP;
END $$;
