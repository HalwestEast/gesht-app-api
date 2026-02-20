import {
  pgTable,
  serial,
  integer,
  varchar,
  timestamp,
  text,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm/relations";
import { user } from "./user.ts";
import { trips } from "./trips.ts";

export const tripInvitations = pgTable("trip_invitations", {
  id: serial("id").primaryKey(),
  tripId: integer("trip_id")
    .notNull()
    .references(() => trips.id, { onDelete: "cascade" }),
  invitedBy: text("invited_by")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  invitedUserId: text("invited_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  status: varchar("status", { length: 20 })
    .$type<"pending" | "accepted" | "rejected">()
    .default("pending")
    .notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  respondedAt: timestamp("responded_at"),
});

export const tripInvitationsRelations = relations(
  tripInvitations,
  ({ one }) => ({
    trip: one(trips, {
      fields: [tripInvitations.tripId],
      references: [trips.id],
    }),
    invitedByUser: one(user, {
      fields: [tripInvitations.invitedBy],
      references: [user.id],
      relationName: "inviter",
    }),
    invitedUser: one(user, {
      fields: [tripInvitations.invitedUserId],
      references: [user.id],
      relationName: "invitee",
    }),
  }),
);
