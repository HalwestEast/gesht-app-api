import { db } from "../lib/index.ts";
import { comments } from "../db/schema/comments.ts";
import { successResponse, errorResponse } from "../utils/responses.ts";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.ts";
import type { Response } from "express";
import { eq, and } from "drizzle-orm";
import {
  commentRelations,
  publishCommentDeleted,
  publishCommentSaved,
} from "../realtime/liveComments.ts";

// Helper: check if user is member of a trip
async function isTripMember(userId: string, tripId: number) {
  const member = await db.query.tripMembers.findFirst({
    where: (tm, { eq }) => and(eq(tm.userId, userId), eq(tm.tripId, tripId)),
  });
  return !!member;
}

// POST /trips/:tripId/comments
export const createComment = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const tripId = Number(req.params.tripId);

  const userId = String(req.userId);
  const { content } = req.body as { content: string };

  if (!tripId || Number.isNaN(tripId)) {
    return errorResponse(res, 400, "Invalid tripId");
  }
  if (!content || !content.trim())
    return errorResponse(res, 400, "Content is required");

  if (!(await isTripMember(userId, tripId))) {
    return errorResponse(res, 403, "User is not a member of this trip");
  }

  try {
    const [newComment] = await db
      .insert(comments)
      .values({
        tripId,
        content,
        authorId: userId,
      })
      .returning();

    if (!newComment) throw new Error("Failed to create comment");

    await publishCommentSaved("comment.created", newComment);

    return successResponse(res, newComment, "Comment created");
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to create comment");
  }
};

// GET /trips/:tripId/comments
export const getTripComments = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const tripId = Number(req.params.tripId);
  const userId = String(req.userId);

  if (!(await isTripMember(userId, tripId))) {
    return errorResponse(res, 403, "User is not a member of this trip");
  }

  try {
    const tripComments = await db.query.comments.findMany({
      where: (c, { eq }) => eq(c.tripId, tripId),
      with: commentRelations,
      orderBy: (c, { asc }) => [asc(c.createdAt), asc(c.id)],
    });

    return successResponse(res, tripComments);
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to fetch comments");
  }
};

// PUT /comments/:commentId
export const updateComment = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const commentId = Number(req.params.commentId);
  const userId = String(req.userId);
  const { content } = req.body as { content: string };


  if (!content || !content.trim())
    return errorResponse(res, 400, "Content is required");

  try {
    const [updatedComment] = await db
      .update(comments)
      .set({ content, updatedAt: new Date() })
      .where(and(eq(comments.id, commentId), eq(comments.authorId, userId)))
      .returning();


    if (!updatedComment)
      return errorResponse(res, 404, "Comment not found or not authorized");

    await publishCommentSaved("comment.updated", updatedComment);

    return successResponse(res, updatedComment, "Comment updated");
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to update comment");
  }
};

// DELETE /comments/:commentId
export const deleteComment = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const commentId = Number(req.params.commentId);
  const userId = String(req.userId);

  try {
    const [deletedComment] = await db
      .delete(comments)
      .where(and(eq(comments.id, commentId), eq(comments.authorId, userId)))
      .returning();

    if (!deletedComment) {
      return errorResponse(res, 404, "Comment not found or not authorized");
    }

    await publishCommentDeleted(deletedComment);

    return successResponse(res, null, "Comment deleted");
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to delete comment");
  }
};
