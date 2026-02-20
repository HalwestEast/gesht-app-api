import {
  pgTable,
  serial,
  integer,
  varchar,
  timestamp,
  boolean,
  index,
  text,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm/relations";
import { user } from "./user.ts";

export const notifications = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    recipientId: text("recipient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    actorId: text("actor_id").references(() => user.id, {
      onDelete: "set null",
    }),
    type: varchar("type", { length: 50 }).notNull(),
    // e.g. "trip_invite", "trip_comment"
    entityType: varchar("entity_type", { length: 50 }).notNull(),
    // e.g. "trip", "invite", "post"
    entityId: text("entity_id").notNull(),
    isRead: boolean("is_read").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    // Index for fetching user's notifications
    index("notifications_recipient_idx").on(t.recipientId),

    // Composite index for fetching unread notifications
    index("notifications_unread_idx").on(t.recipientId, t.isRead),

    // Composite index for efficient cascade deletes when entities are deleted
    index("notifications_entity_idx").on(t.entityType, t.entityId),

    // Optional: Index for fetching notifications by creation time
    index("notifications_created_at_idx").on(t.createdAt),
  ],
);

export const notificationsRelations = relations(notifications, ({ one }) => ({
  recipient: one(user, {
    fields: [notifications.recipientId],
    references: [user.id],
    relationName: "notificationRecipient",
  }),
  actor: one(user, {
    fields: [notifications.actorId],
    references: [user.id],
    relationName: "notificationActor",
  }),
}));
