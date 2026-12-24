import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  timestamp,
  decimal,
  pgEnum,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm/relations";
import { user } from "./user.ts";
import { tripMembers } from "./tripMembers.ts";
import { tripsToTags } from "./tags.ts";
import { tripImages } from "./tripImages.ts";
import { tripMemberResponsibilities } from "./Tripmemberresponsibilities.ts";

export const tripStatusEnum = pgEnum("trip_status", [
  "planning",
  "confirmed",
  "ongoing",
  "completed",
  "cancelled",
]);

export const trips = pgTable("trips", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  destination: varchar("destination", { length: 255 }),
  // The trip's map pin: both set or both null (see schemas/tripSchema.ts).
  // mode "number" because decimals are read as strings by default.
  destinationLat: decimal("destination_lat", {
    precision: 10,
    scale: 7,
    mode: "number",
  }),
  destinationLng: decimal("destination_lng", {
    precision: 10,
    scale: 7,
    mode: "number",
  }),
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  createdBy: text("created_by")
    .references(() => user.id, { onDelete: "cascade" })
    .notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  deletedAt: timestamp("deleted_at"),
  cancelledAt: timestamp("canceled_at"),
});

export const tripsRelations = relations(trips, ({ one, many }) => ({
  creator: one(user, {
    fields: [trips.createdBy],
    references: [user.id],
    relationName: "creator",
  }),
  members: many(tripMembers),
  tripsToTags: many(tripsToTags),
  images: many(tripImages),
  responsibilities: many(tripMemberResponsibilities),
}));
