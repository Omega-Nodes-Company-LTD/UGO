CREATE TABLE "subscription_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid,
	"period_month" text NOT NULL,
	"kind" text DEFAULT 'receipt' NOT NULL,
	"amount_eur" numeric(10, 2) NOT NULL,
	"received_on" date NOT NULL,
	"document_ref" text,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_receipts_month" CHECK ("subscription_receipts"."period_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "subscription_receipts_kind" CHECK ("subscription_receipts"."kind" in ('receipt', 'reversal')),
	CONSTRAINT "subscription_receipts_amount" CHECK ("subscription_receipts"."amount_eur" > 0),
	CONSTRAINT "subscription_receipts_ref" CHECK ("subscription_receipts"."document_ref" is null or "subscription_receipts"."document_ref" ~ '^[A-Za-z0-9/_-]{1,40}$')
);
--> statement-breakpoint
ALTER TABLE "subscription_receipts" ADD CONSTRAINT "subscription_receipts_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "subscription_receipts_account_month_idx" ON "subscription_receipts" USING btree ("account_id","period_month");--> statement-breakpoint
-- ADR-136, il muro delle ricevute. SCRITTO A MANO in coda, come la `0064`: drizzle-kit non modella le politiche.
--
-- Le ricevute hanno `account_id`, ma NON sono dati della casa: sono la contabilità dell'operatore SU quella casa, e il
-- proprietario non le deve vedere. Quindi la politica non è «la mia casa» ma il contesto dell'operatore (`app.operator`,
-- dichiarato da `withOperator`), come per il listino. Il proprietario della tabella — la connessione di
-- `ugo cost-report` e dei backup — non è soggetto alle politiche.
DO $$
BEGIN
  EXECUTE 'ALTER TABLE subscription_receipts ENABLE ROW LEVEL SECURITY';
  EXECUTE 'DROP POLICY IF EXISTS subscription_receipts_operator ON subscription_receipts';
  EXECUTE 'CREATE POLICY subscription_receipts_operator ON subscription_receipts'
    ' USING (current_setting(''app.operator'', true) = ''on'')'
    ' WITH CHECK (current_setting(''app.operator'', true) = ''on'')';
END
$$;--> statement-breakpoint
-- Solo inserimenti: uno sbaglio si corregge con uno storno, non riscrivendo il passato (come `feedings`, `0034`).
REVOKE UPDATE, DELETE ON subscription_receipts FROM ugo_app;
