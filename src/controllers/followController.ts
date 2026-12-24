import { eq, and } from "drizzle-orm";
import { follows, notifications, user as users } from "../db/schema/index.js";
import { successResponse, errorResponse } from "../utils/responses.js";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import { db } from "../lib/index.ts";
import { publishNotifications } from "../realtime/liveNotifications.ts";

/** GET Following */
export const getFollowing = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const userId = String(req.userId);

  try {
    const following = await db.query.follows.findMany({
      where: (f, { eq }) => eq(f.followerId, userId),
      with: {
        followingUser: {
          columns: {
            id: true,
            name: true,
            email: true,
            image: true,
            username: true,
          },
        },
      },
    });

    return successResponse(res, following);
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to fetch following");
  }
};

/** GET Followers */
export const getFollowers = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const userId = String(req.userId);

  try {
    const followers = await db.query.follows.findMany({
      where: (f, { eq }) => eq(f.followingId, userId),
      with: {
        followerUser: { columns: { id: true, name: true, email: true } },
      },
    });

    return successResponse(res, { data: followers });
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to fetch followers");
  }
};

/** POST Follow User */
export const followUser = async (req: AuthenticatedRequest, res: Response) => {
  const userId = String(req.userId);
  const { followUserId } = req.body;

  if (userId === followUserId)
    return errorResponse(res, 400, "Cannot follow yourself");

  try {
    const targetUser = await db.query.user.findFirst({
      where: (u, { eq }) => eq(u.id, followUserId),
    });
    if (!targetUser) return errorResponse(res, 404, "User not found");

    const existingFollow = await db.query.follows.findFirst({
      where: (f, { and, eq }) =>
        and(eq(f.followerId, userId), eq(f.followingId, followUserId)),
    });
    if (existingFollow)
      return errorResponse(res, 400, "Already following this user");

    let followNotifications: { id: number }[] = [];

    const result = await db.transaction(async (tx) => {
      const [newFollow] = await tx
        .insert(follows)
        .values({
          followerId: userId,
          followingId: followUserId,
        })
        .returning();

      if (!newFollow) {
        throw new Error("Failed to create follow");
      }

      // Create notification for the followed user
      followNotifications = await tx
        .insert(notifications)
        .values({
          recipientId: String(followUserId),
          actorId: String(userId),
          type: "user_follow",
          entityType: "user",
          entityId: userId,
          isRead: false,
        })
        .returning({ id: notifications.id });

      return newFollow;
    });

    await publishNotifications(followNotifications);

    return successResponse(res, { data: result });
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to follow user");
  }
};

/** DELETE Unfollow User */
export const unfollowUser = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const userId = String(req.userId);
  const { unfollowUserId } = req.body;

  try {
    const deleted = await db
      .delete(follows)
      .where(
        and(
          eq(follows.followerId, userId),
          eq(follows.followingId, unfollowUserId),
        ),
      )
      .returning();

    if (!deleted.length)
      return errorResponse(res, 400, "Not following this user");

    return successResponse(res, {
      message: `Unfollowed ${unfollowUserId} successfully`,
    });
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to unfollow user");
  }
};
