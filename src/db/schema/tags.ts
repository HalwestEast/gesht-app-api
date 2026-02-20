import {
  pgTable,
  serial,
  varchar,
  timestamp,
  integer,
  primaryKey,
  uniqueIndex,
  text,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm/relations";
import { trips } from "./trips.ts";
import { user } from "./user.ts";

// Tags table
export const tags = pgTable(
  "tags",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .references(() => user.id, { onDelete: "cascade" })
      .notNull(),
    name: varchar("name", { length: 50 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    uniqueUserTag: uniqueIndex("user_tag_unique").on(table.userId, table.name),
  }),
);

// Junction table for many-to-many relationship
export const tripsToTags = pgTable(
  "trips_to_tags",
  {
    tripId: integer("trip_id")
      .references(() => trips.id, { onDelete: "cascade" })
      .notNull(),
    tagId: integer("tag_id")
      .references(() => tags.id, { onDelete: "cascade" })
      .notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.tripId, table.tagId] })],
);

// Relations
export const tagsRelations = relations(tags, ({ many }) => ({
  tripsToTags: many(tripsToTags),
}));

export const tripsToTagsRelations = relations(tripsToTags, ({ one }) => ({
  trip: one(trips, {
    fields: [tripsToTags.tripId],
    references: [trips.id],
  }),
  tag: one(tags, {
    fields: [tripsToTags.tagId],
    references: [tags.id],
  }),
}));
