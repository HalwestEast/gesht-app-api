CREATE TYPE "public"."responsibility_type" AS ENUM('driver', 'navigator', 'housing', 'meal_planner', 'cooking', 'groceries', 'budget_tracker', 'expense_splitter', 'trip_organizer', 'itinerary_planner', 'activity_booker', 'photographer', 'group_communicator', 'other');--> statement-breakpoint
CREATE TABLE "trip_member_responsibilities" (
	"id" serial PRIMARY KEY NOT NULL,
	"trip_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"responsibility" "responsibility_type" NOT NULL,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "trip_member_responsibilities" ADD CONSTRAINT "trip_member_responsibilities_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_member_responsibilities" ADD CONSTRAINT "trip_member_responsibilities_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;