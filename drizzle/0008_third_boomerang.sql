ALTER TABLE "trips_diary" ADD COLUMN "trip_id" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "trips_diary" ADD COLUMN "rating" real;--> statement-breakpoint
ALTER TABLE "trips_diary" ADD CONSTRAINT "trips_diary_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_trips_diary_trip" ON "trips_diary" USING btree ("trip_id");--> statement-breakpoint
ALTER TABLE "trips_diary" DROP COLUMN "trip_name";--> statement-breakpoint
ALTER TABLE "trips_diary" DROP COLUMN "trip_description";--> statement-breakpoint
ALTER TABLE "trips_diary" DROP COLUMN "destination";--> statement-breakpoint
ALTER TABLE "trips_diary" DROP COLUMN "start_date";--> statement-breakpoint
ALTER TABLE "trips_diary" DROP COLUMN "end_date";--> statement-breakpoint
ALTER TABLE "trips_diary" DROP COLUMN "original_trip_id";