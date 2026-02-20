import {
  pgTable,
  serial,
  text,
  timestamp,
  integer,
  index,
  unique,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { user } from "./user.ts";
import { trips } from "./trips.ts";

export const removedTrips = pgTable(
  "removed_trips",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .references(() => user.id, { onDelete: "cascade" })
      .notNull(),
    tripId: integer("trip_id")
      .references(() => trips.id, { onDelete: "cascade" })
      .notNull(),
    removedAt: timestamp("removed_at").defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index("idx_removed_trips_user").on(table.userId),
    tripIdx: index("idx_removed_trips_trip").on(table.tripId),
    uniqueUserTrip: unique("unique_user_trip_removed").on(
      table.userId,
      table.tripId,
    ),
  }),
);

export const removedTripsRelations = relations(removedTrips, ({ one }) => ({
  user: one(user, {
    fields: [removedTrips.userId],
    references: [user.id],
  }),
  trip: one(trips, {
    fields: [removedTrips.tripId],
    references: [trips.id],
  }),
}));
