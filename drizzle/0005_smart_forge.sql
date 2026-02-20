CREATE TABLE "trips_diary" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"trip_id" integer NOT NULL,
	"notes" text,
	"added_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "trips_diary" ADD CONSTRAINT "trips_diary_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trips_diary" ADD CONSTRAINT "trips_diary_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "unique_user_trip_diary" ON "trips_diary" USING btree ("user_id","trip_id");--> statement-breakpoint
CREATE INDEX "idx_trips_diary_user" ON "trips_diary" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_trips_diary_trip" ON "trips_diary" USING btree ("trip_id");