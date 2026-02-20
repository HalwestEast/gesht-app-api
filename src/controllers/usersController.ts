import { successResponse, errorResponse } from "../utils/responses.js";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import { db } from "../lib/index.ts";

/** GET /users/discover - List all users except logged-in user, include follow status */
export const discoverUsers = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const userId = String(req.userId);

  try {
    const allUsers = await db.query.user.findMany({
      where: (u, { not, eq }) => not(eq(u.id, userId)),
    });

    const following = await db.query.follows.findMany({
      where: (f, { eq }) => eq(f.followerId, userId),
      columns: { followingId: true },
    });

    const followingSet = new Set(following.map((f) => f.followingId));

    const usersWithFollowStatus = allUsers.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      createdAt: u.createdAt,
      isFollowing: followingSet.has(u.id),
    }));

    return successResponse(res, { data: usersWithFollowStatus });
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to fetch users");
  }
};
