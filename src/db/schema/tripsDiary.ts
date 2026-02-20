import {
  pgTable,
  serial,
  text,
  timestamp,
  index,
  integer,
  real,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { user } from "./user.ts";
import { trips } from "./trips.ts";

export const tripsDiary = pgTable(
  "trips_diary",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .references(() => user.id, { onDelete: "cascade" })
      .notNull(),
    tripId: integer("trip_id")
      .references(() => trips.id, { onDelete: "cascade" })
      .notNull(),
    notes: text("notes"),
    rating: real("rating"), // 0-5 scale
    addedAt: timestamp("added_at").defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index("idx_trips_diary_user").on(table.userId),
    tripIdx: index("idx_trips_diary_trip").on(table.tripId),
  }),
);

export const tripsDiaryRelations = relations(tripsDiary, ({ one }) => ({
  user: one(user, {
    fields: [tripsDiary.userId],
    references: [user.id],
  }),
  trip: one(trips, {
    fields: [tripsDiary.tripId],
    references: [trips.id],
  }),
}));
