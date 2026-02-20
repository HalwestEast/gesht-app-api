ALTER TABLE "trips_diary" RENAME COLUMN "trip_id" TO "original_trip_id";--> statement-breakpoint
ALTER TABLE "trips_diary" DROP CONSTRAINT "trips_diary_trip_id_trips_id_fk";
--> statement-breakpoint
DROP INDEX "unique_user_trip_diary";--> statement-breakpoint
DROP INDEX "idx_trips_diary_trip";--> statement-breakpoint
ALTER TABLE "trips_diary" ADD COLUMN "trip_name" text NOT NULL;--> statement-breakpoint
ALTER TABLE "trips_diary" ADD COLUMN "trip_description" text;--> statement-breakpoint
ALTER TABLE "trips_diary" ADD COLUMN "destination" text;--> statement-breakpoint
ALTER TABLE "trips_diary" ADD COLUMN "start_date" timestamp;--> statement-breakpoint
ALTER TABLE "trips_diary" ADD COLUMN "end_date" timestamp;