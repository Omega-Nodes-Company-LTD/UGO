ALTER TABLE "adoptions" ADD COLUMN "payment_provider_ref" text;--> statement-breakpoint
ALTER TABLE "adoptions" ADD COLUMN "amount_cents" integer;--> statement-breakpoint
ALTER TABLE "adoptions" ADD COLUMN "paid_via" text;--> statement-breakpoint
CREATE UNIQUE INDEX "adoptions_provider_ref_uq" ON "adoptions" USING btree ("payment_provider_ref") WHERE "adoptions"."payment_provider_ref" is not null;--> statement-breakpoint
ALTER TABLE "adoptions" ADD CONSTRAINT "adoptions_paid_via_check" CHECK ("adoptions"."paid_via" is null or "adoptions"."paid_via" in ('manual','collector'));--> statement-breakpoint
ALTER TABLE "adoptions" ADD CONSTRAINT "adoptions_amount_check" CHECK ("adoptions"."amount_cents" is null or "adoptions"."amount_cents" > 0);