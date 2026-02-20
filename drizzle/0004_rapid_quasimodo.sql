ALTER TABLE "trips" ADD COLUMN "canceled_at" timestamp;--> statement-breakpoint
ALTER TABLE "trips" DROP COLUMN "status";