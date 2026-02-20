import { successResponse, errorResponse } from "../utils/responses.js";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/authMiddleware.js";
import { db } from "../lib/index.ts";
import { user as users } from "../db/schema/index.js";
import { eq } from "drizzle-orm";

/** GET /me - Get current user */
export const getMe = async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.userId;

  if (!userId) {
    return errorResponse(res, 401, "Unauthorized");
  }

  try {
    const found = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, userId));

    const user = found[0];

    if (!user) {
      return errorResponse(res, 404, "User not found");
    }

    return successResponse(res, user);
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to fetch user");
  }
};
