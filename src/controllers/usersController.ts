import { and, asc, eq, ilike, inArray, isNotNull, ne, or, sql } from "drizzle-orm";
import { successResponse, errorResponse } from "../utils/responses.js";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import { db } from "../lib/index.ts";
import { follows, tripsDiary, user as users } from "../db/schema/index.ts";

/** Usernames are shown as "@name", so people often type the "@". Lowercase like stored usernames. */
const normalizeUsernameInput = (value: string) =>
  value.trim().replace(/^@+/, "").toLowerCase();

const SEARCH_MAX_QUERY_LENGTH = 50;
const SEARCH_DEFAULT_LIMIT = 20;
const SEARCH_MAX_LIMIT = 50;

/** Escape ILIKE wildcards so they match literally ("_" is common in usernames). */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

/** Trims, drops a leading "@", squeezes spaces, lowercases and caps the length. */
export function normalizeSearchQuery(raw: string): string {
  return normalizeUsernameInput(raw)
    .replace(/\s+/g, " ")
    .slice(0, SEARCH_MAX_QUERY_LENGTH)
    .trim();
}

export interface UserSearchResult {
  id: string;
  name: string;
  username: string | null;
  displayUsername: string | null;
  image: string | null;
  isFollowing: boolean;
}

/**
 * Finds people by username, display username or name: partial and case-insensitive.
 * Every word must match ("ali hemin" finds "Hêmin Ali" / @hemin_ali).
 * Best matches first: exact username, then username or name starting with the text.
 * Never returns the viewer, users without a username, or anyone's email.
 */
export async function searchUsersFor(
  viewerId: string,
  rawQuery: string,
  limit = SEARCH_DEFAULT_LIMIT,
): Promise<{ users: UserSearchResult[]; hasMore: boolean }> {
  const query = normalizeSearchQuery(rawQuery);
  if (!query) return { users: [], hasMore: false };

  const matchesEveryWord = and(
    ...query.split(" ").map((word) => {
      const pattern = `%${escapeLike(word)}%`;
      return or(
        ilike(users.username, pattern),
        ilike(users.displayUsername, pattern),
        ilike(users.name, pattern),
      );
    }),
  );

  const asUsername = query.replace(/ /g, "_");
  const rank = sql`case
    when ${users.username} = ${asUsername} then 0
    when ${users.username} ilike ${`${escapeLike(asUsername)}%`} then 1
    when ${users.name} ilike ${`${escapeLike(query)}%`} then 2
    else 3
  end`;

  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      username: users.username,
      displayUsername: users.displayUsername,
      image: users.image,
    })
    .from(users)
    .where(
      and(ne(users.id, viewerId), isNotNull(users.username), matchesEveryWord),
    )
    .orderBy(rank, asc(users.username))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;

  const followed =
    page.length === 0
      ? []
      : await db
          .select({ id: follows.followingId })
          .from(follows)
          .where(
            and(
              eq(follows.followerId, viewerId),
              inArray(
                follows.followingId,
                page.map((u) => u.id),
              ),
            ),
          );
  const followedIds = new Set(followed.map((f) => f.id));

  return {
    users: page.map((u) => ({ ...u, isFollowing: followedIds.has(u.id) })),
    hasMore,
  };
}

/** GET /users/search?q=:text&limit=:n - Find people by username or name */
export const searchUsers = async (req: AuthenticatedRequest, res: Response) => {
  const viewerId = String(req.userId);
  const { q } = req.query;

  if (typeof q !== "string" || !q.trim()) {
    return errorResponse(res, 400, "Search text is required");
  }

  const rawLimit = Number(req.query.limit);
  const limit =
    Number.isInteger(rawLimit) && rawLimit > 0
      ? Math.min(rawLimit, SEARCH_MAX_LIMIT)
      : SEARCH_DEFAULT_LIMIT;

  try {
    return successResponse(res, await searchUsersFor(viewerId, q, limit));
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to search users");
  }
};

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
      where: (u, { eq }) => eq(u.username, normalizeUsernameInput(username)),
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
      where: (u, { eq }) => eq(u.username, normalizeUsernameInput(username)),
    });

    if (!foundUser) {
      return errorResponse(res, 404, "User not found");
    }

    const follow = await db.query.follows.findFirst({
      where: (f, { eq, and }) =>
        and(eq(f.followerId, viewerId), eq(f.followingId, foundUser.id)),
    });

    // The trips they've finished and added to their diary
    const tripCount = await db.$count(
      tripsDiary,
      eq(tripsDiary.userId, foundUser.id),
    );

    return successResponse(res, {
      id: foundUser.id,
      name: foundUser.name,
      username: foundUser.username,
      displayUsername: foundUser.displayUsername,
      image: foundUser.image,
      bio: foundUser.bio,
      location: foundUser.location,
      createdAt: foundUser.createdAt,
      tripCount,
      isFollowing: !!follow,
      isOwnProfile: foundUser.id === viewerId,
    });
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to fetch user profile");
  }
};
