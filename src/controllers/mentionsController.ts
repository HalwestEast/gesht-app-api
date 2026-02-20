import { db } from "../lib/index.ts";
import { mentions, comments } from "../db/schema/comments.ts";
import { tripMembers } from "../db/schema/tripMembers.ts";
import { successResponse, errorResponse } from "../utils/responses.ts";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.ts";
import type { Response } from "express";
import { eq, and } from "drizzle-orm";

// Helper: check if user is member of a trip
async function isTripMember(userId: string, tripId: number) {
  const member = await db.query.tripMembers.findFirst({
    where: (tm, { eq }) => and(eq(tm.userId, userId), eq(tm.tripId, tripId)),
  });
  return !!member;
}

// Helper: get the tripId of a comment
async function getTripIdForComment(commentId: number) {
  const comment = await db.query.comments.findFirst({
    where: (c, { eq }) => eq(c.id, commentId),
  });
  return comment?.tripId;
}

// POST /comments/:commentId/mentions
export const createMention = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const commentId = Number(req.params.commentId);
  const { userId: mentionedUserId } = req.body as { userId: string };
  const requesterId = String(req.userId);

  if (!mentionedUserId)
    return errorResponse(res, 400, "Mentioned userId is required");

  const tripId = await getTripIdForComment(commentId);
  if (!tripId) return errorResponse(res, 404, "Comment not found");

  if (!(await isTripMember(requesterId, tripId))) {
    return errorResponse(res, 403, "You are not a member of this trip");
  }

  // Optional: check that mentioned user is a member
  if (!(await isTripMember(mentionedUserId, tripId))) {
    return errorResponse(
      res,
      400,
      "Cannot mention a user who is not a trip member",
    );
  }

  try {
    const [newMention] = await db
      .insert(mentions)
      .values({
        commentId,
        userId: mentionedUserId,
      })
      .returning();

    return successResponse(res, newMention, "Mention created");
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to create mention");
  }
};

// GET /comments/:commentId/mentions
export const getMentions = async (req: AuthenticatedRequest, res: Response) => {
  const commentId = Number(req.params.commentId);
  const requesterId = String(req.userId);

  const tripId = await getTripIdForComment(commentId);
  if (!tripId) return errorResponse(res, 404, "Comment not found");

  if (!(await isTripMember(requesterId, tripId))) {
    return errorResponse(res, 403, "You are not a member of this trip");
  }

  try {
    const mentionsList = await db.query.mentions.findMany({
      where: (m, { eq }) => eq(m.commentId, commentId),
      with: { user: true, comment: true },
    });

    return successResponse(res, mentionsList);
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to fetch mentions");
  }
};

// DELETE /mentions/:mentionId
export const deleteMention = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const mentionId = Number(req.params.mentionId);
  const requesterId = String(req.userId);

  try {
    // Optional: allow only comment author or mentioned user to delete
    const mention = await db.query.mentions.findFirst({
      where: (m, { eq }) => eq(m.id, mentionId),
      with: { comment: true },
    });
    if (!mention) return errorResponse(res, 404, "Mention not found");

    const tripId = mention.comment.tripId;
    if (!(await isTripMember(requesterId, tripId))) {
      return errorResponse(res, 403, "You are not a member of this trip");
    }

    if (
      requesterId !== mention.userId &&
      requesterId !== mention.comment.authorId
    ) {
      return errorResponse(res, 403, "Not authorized to delete this mention");
    }

    const result = await db
      .delete(mentions)
      .where(eq(mentions.id, mentionId))
      .returning();

    if (result.length === 0)
      return errorResponse(res, 404, "Mention not found");

    return successResponse(res, null, "Mention deleted");
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to delete mention");
  }
};
