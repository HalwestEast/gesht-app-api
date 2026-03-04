import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm/relations";
import { trips } from "./trips.ts";
import { user } from "./user.ts";

export const tripImages = pgTable("trip_images", {
  id: serial("id").primaryKey(),
  tripId: integer("trip_id")
    .references(() => trips.id, { onDelete: "cascade" })
    .notNull(),
  uploadedBy: text("uploaded_by")
    .references(() => user.id, { onDelete: "cascade" })
    .notNull(),
  url: text("url").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const tripImagesRelations = relations(tripImages, ({ one }) => ({
  trip: one(trips, {
    fields: [tripImages.tripId],
    references: [trips.id],
  }),
  uploader: one(user, {
    fields: [tripImages.uploadedBy],
    references: [user.id],
  }),
}));
