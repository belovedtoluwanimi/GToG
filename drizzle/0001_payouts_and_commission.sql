ALTER TABLE "orders" ADD COLUMN "platform_fee" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "subaccount_code" text;--> statement-breakpoint
ALTER TABLE "payout_accounts" ADD COLUMN "bank_code" text;--> statement-breakpoint
ALTER TABLE "payout_accounts" ADD COLUMN "subaccount_code" text;--> statement-breakpoint
ALTER TABLE "payout_accounts" ADD COLUMN "verified_at" timestamp with time zone;