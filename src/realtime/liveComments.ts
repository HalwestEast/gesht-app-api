/**
 * Pushes comment changes to the trip's members who are online, as they happen.
 *
 * Uses the same connections as live notifications: each member's
 * NotificationHub gets a copy. The members are looked up for every change, so
 * someone who left or was removed from the trip stops receiving its comments
 * straight away.
 *
 * Postgres stays the source of truth. If sending fails, nothing is lost: the
 * client sees the change on its next GET /api/trips/:tripId/comments.
 *
 * Messages (`<comment>` has the same shape as an item of that GET):
 * - { "type": "comment.created", "data": <comment> }
 * - { "type": "comment.updated", "data": <comment> }
 * - { "type": "comment.deleted", "data": { "id", "tripId" } }
 *
 * Call these AFTER the change is committed and before sending the response
 * (they read the database). They never throw.
 */
import { db } from "../lib/index.ts";
import { getLivePublisher } from "./livePublisher.ts";

/**
 * What is loaded with a comment sent to the client. Only public author fields:
 * the rest of the `user` row (like the email) must not be sent.
 */
export const commentRelations = {
  author: { columns: { id: true, name: true, image: true } },
  mentions: true,
} as const;

interface CommentRef {
  id: number;
  tripId: number;
}

/** Includes the author, so their other tabs and devices update too. */
async function findMemberIds(tripId: number) {
  const members = await db.query.tripMembers.findMany({
    where: (tm, { eq }) => eq(tm.tripId, tripId),
    columns: { userId: true },
  });
  return new Set(members.map((m) => m.userId));
}

export async function publishCommentSaved(
  type: "comment.created" | "comment.updated",
  { id, tripId }: CommentRef,
): Promise<void> {
  const publish = getLivePublisher();
  if (!publish) return;

  try {
    const [comment, memberIds] = await Promise.all([
      db.query.comments.findFirst({
        where: (c, { eq }) => eq(c.id, id),
        with: commentRelations,
      }),
      findMemberIds(tripId),
    ]);
    if (!comment) return; // Deleted in the meantime

    const message = JSON.stringify({ type, data: comment });
    for (const userId of memberIds) publish(userId, message);
  } catch (err) {
    console.error(`[live] failed to publish ${type}:`, err);
  }
}

export async function publishCommentDeleted({
  id,
  tripId,
}: CommentRef): Promise<void> {
  const publish = getLivePublisher();
  if (!publish) return;

  try {
    const message = JSON.stringify({
      type: "comment.deleted",
      data: { id, tripId },
    });
    for (const userId of await findMemberIds(tripId)) publish(userId, message);
  } catch (err) {
    console.error("[live] failed to publish comment.deleted:", err);
  }
}
