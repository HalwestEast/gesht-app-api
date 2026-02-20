CREATE TABLE "removed_trips" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"trip_id" integer NOT NULL,
	"removed_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "unique_user_trip_removed" UNIQUE("user_id","trip_id")
);
--> statement-breakpoint
ALTER TABLE "removed_trips" ADD CONSTRAINT "removed_trips_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "removed_trips" ADD CONSTRAINT "removed_trips_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_removed_trips_user" ON "removed_trips" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_removed_trips_trip" ON "removed_trips" USING btree ("trip_id");