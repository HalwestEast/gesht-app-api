import { pgTable, serial, integer, timestamp, text } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm/relations";
import { user } from "./user.ts";
import { trips } from "./trips.ts";

export const comments = pgTable("comments", {
  id: serial("id").primaryKey(),
  content: text("content").notNull(),
  tripId: integer("trip_id")
    .notNull()
    .references(() => trips.id, { onDelete: "cascade" }),
  authorId: text("author_id")
    .notNull()
    .references(() => user.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const mentions = pgTable("mentions", {
  id: serial("id").primaryKey(),
  commentId: integer("comment_id")
    .notNull()
    .references(() => comments.id),
  userId: text("user_id")
    .notNull()
    .references(() => user.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Relations
export const commentsRelations = relations(comments, ({ one, many }) => ({
  author: one(user, {
    fields: [comments.authorId],
    references: [user.id],
  }),
  trip: one(trips, {
    fields: [comments.tripId],
    references: [trips.id],
  }),
  mentions: many(mentions),
}));

export const mentionsRelations = relations(mentions, ({ one }) => ({
  comment: one(comments, {
    fields: [mentions.commentId],
    references: [comments.id],
  }),
  user: one(user, {
    fields: [mentions.userId],
    references: [user.id],
  }),
}));

export const userCommentsRelations = relations(user, ({ many }) => ({
  comments: many(comments),
  mentions: many(mentions),
}));
