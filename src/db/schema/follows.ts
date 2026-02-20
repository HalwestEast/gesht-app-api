import { pgTable, serial, integer, timestamp, text } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm/relations";
import { user } from "./user.ts";

export const follows = pgTable("follows", {
  id: serial("id").primaryKey(),
  followerId: text("follower_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  followingId: text("following_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const followsRelations = relations(follows, ({ one }) => ({
  followerUser: one(user, {
    fields: [follows.followerId],
    references: [user.id],
    relationName: "follower",
  }),
  followingUser: one(user, {
    fields: [follows.followingId],
    references: [user.id],
    relationName: "following",
  }),
}));
