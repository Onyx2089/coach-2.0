ALTER TABLE "settings" ADD COLUMN "intervals_api_key_enc" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "intervals_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "intervals_status" text;