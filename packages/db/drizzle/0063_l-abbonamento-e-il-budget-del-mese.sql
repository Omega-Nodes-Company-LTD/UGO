ALTER TABLE "accounts" ADD COLUMN "subscription_status" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "subscription_plan" text;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "monthly_budget_usd" numeric(10, 4);--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "warning_enabled" boolean;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "warning_scope" text;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "warning_days" integer;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_subscription_status" CHECK ("accounts"."subscription_status" in ('none', 'trial', 'active', 'suspended', 'cancelled'));--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_warning_scope" CHECK ("accounts"."warning_scope" is null or "accounts"."warning_scope" in ('all_installations', 'active_subscriptions'));--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_warning_days" CHECK ("accounts"."warning_days" is null or "accounts"."warning_days" between 1 and 31);--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_monthly_budget" CHECK ("accounts"."monthly_budget_usd" is null or "accounts"."monthly_budget_usd" >= 0);