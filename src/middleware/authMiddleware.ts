import { fromNodeHeaders } from "better-auth/node";
import { errorResponse } from "../utils/responses.js";
import type { Request, Response, NextFunction } from "express";
import { auth } from "../utils/auth.ts";

/** Custom Request type extended with userId and session */
export interface AuthenticatedRequest extends Request {
  userId?: string;
  session?: {
    user: {
      id: string;
      email: string;
      name: string;
    };
    session: {
      id: string;
      userId: string;
      expiresAt: Date;
    };
  };
}

/** Authentication middleware using Better Auth */
export const authMiddleware = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session || !session.user) {
      return errorResponse(res, 401, "Unauthorized - No valid session");
    }

    req.userId = session.user.id;
    req.session = session;

    next();
  } catch (err) {
    console.error("Session verification failed:", err);
    return errorResponse(res, 401, "Invalid or expired session");
  }
};
