import {
  pgTable,
  serial,
  integer,
  text,
  timestamp,
  pgEnum,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm/relations";
import { user } from "./user.ts";
import { trips } from "./trips.ts";

export const responsibilityTypeEnum = pgEnum("responsibility_type", [
  // Getting There
  "driver",
  "navigator",

  // Stay & Food
  "housing",
  "meal_planner",
  "cooking",
  "groceries",

  // Money
  "budget_tracker",
  "expense_splitter",

  // Planning
  "trip_organizer",
  "itinerary_planner",
  "activity_booker",

  // On the day
  "photographer",
  "group_communicator",

  "other",
]);

export const tripMemberResponsibilities = pgTable(
  "trip_member_responsibilities",
  {
    id: serial("id").primaryKey(),
    tripId: integer("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    responsibility: responsibilityTypeEnum("responsibility").notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
);

export const tripMemberResponsibilitiesRelations = relations(
  tripMemberResponsibilities,
  ({ one }) => ({
    trip: one(trips, {
      fields: [tripMemberResponsibilities.tripId],
      references: [trips.id],
    }),
    user: one(user, {
      fields: [tripMemberResponsibilities.userId],
      references: [user.id],
    }),
  }),
);
