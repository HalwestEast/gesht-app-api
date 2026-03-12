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

/** GET /users/find?username=:username - Find a specific user by exact username */
export const findUserByUsername = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const userId = String(req.userId);
  const { username } = req.query;

  if (!username || typeof username !== "string") {
    return errorResponse(res, 400, "Username is required");
  }

  try {
    const foundUser = await db.query.user.findFirst({
      where: (u, { eq }) => eq(u.username, username.trim().toLowerCase()),
    });

    if (!foundUser) {
      return errorResponse(res, 404, "User not found");
    }

    if (foundUser.id === userId) {
      return errorResponse(res, 400, "Cannot search for yourself");
    }

    const follow = await db.query.follows.findFirst({
      where: (f, { eq, and }) =>
        and(eq(f.followerId, userId), eq(f.followingId, foundUser.id)),
    });

    return successResponse(res, {
      data: {
        id: foundUser.id,
        name: foundUser.name,
        username: foundUser.username,
        image: foundUser.image,
        createdAt: foundUser.createdAt,
        isFollowing: !!follow,
      },
    });
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to find user");
  }
};

/** GET /users/:username/profile - Get public profile of a user by username */
export const getUserProfile = async (
  req: AuthenticatedRequest,
  res: Response,
) => {
  const viewerId = String(req.userId);
  const { username } = req.params;

  if (!username) {
    return errorResponse(res, 400, "Username is required");
  }

  try {
    const foundUser = await db.query.user.findFirst({
      where: (u, { eq }) => eq(u.username, username.trim().toLowerCase()),
    });

    if (!foundUser) {
      return errorResponse(res, 404, "User not found");
    }

    const follow = await db.query.follows.findFirst({
      where: (f, { eq, and }) =>
        and(eq(f.followerId, viewerId), eq(f.followingId, foundUser.id)),
    });

    return successResponse(res, {
      id: foundUser.id,
      name: foundUser.name,
      username: foundUser.username,
      displayUsername: foundUser.displayUsername,
      image: foundUser.image,
      bio: foundUser.bio,
      location: foundUser.location,
      createdAt: foundUser.createdAt,
      isFollowing: !!follow,
      isOwnProfile: foundUser.id === viewerId,
    });
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to fetch user profile");
  }
};
