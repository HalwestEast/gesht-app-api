import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { toNodeHandler } from "better-auth/node";
import { createRouteHandler } from "uploadthing/express";
import { auth } from "./utils/auth.ts";
import { uploadRouter } from "./lib/uploadthing.ts";
/* Middleware */
import { errorHandler } from "./middleware/errorHandler.js";
import { authMiddleware } from "./middleware/authMiddleware.js";
import { requestScopedDb } from "./middleware/requestDb.ts";
/* Routes */
import tripsRouter from "./routes/trips.js";
import tripInvitationsRouter from "./routes/tripInvite.js";
import followRouter from "./routes/follow.js";
import tripImagesRouter from "./routes/tripImages.js";
import discoverUsers from "./routes/users.js";
import notificationsRoutes from "./routes/notificationsRouter.js";
import commentsRouter from "./routes/commentsRouter.ts";
import { getMe } from "./routes/me.ts";

export interface CreateAppOptions {
  /** In-memory rate limiting on /api. Only useful on a long-running Node server. */
  rateLimit?: boolean;
  /** Open a new database connection for every request. Required on Cloudflare Workers. */
  requestScopedDb?: boolean;
}

/**
 * Builds the Express app. Shared by both entry points:
 * - index.ts  (Node server)
 * - worker.ts (Cloudflare Workers)
 */
export function createApp({
  rateLimit: useRateLimit = true,
  requestScopedDb: useRequestScopedDb = false,
}: CreateAppOptions = {}) {
  const app = express();

  app.set("trust proxy", 1);

  app.use(helmet());

  if (useRateLimit) {
    const limiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 500,
    });
    app.use("/api", limiter);
  }

  app.use(
    cors({
      origin: process.env.FRONTEND_URL,
      credentials: true,
      maxAge: 86400,
    }),
  );

  /* Must come before anything that uses the database (Better Auth, uploads, routes) */
  if (useRequestScopedDb) {
    app.use(requestScopedDb);
  }

  /* BetterAuth auth endpoints — must stay before express.json() */
  app.all("/api/auth/*splat", toNodeHandler(auth));

  /** Global Middlewares */
  app.use(express.json({ limit: "10kb" }));

  app.use(
    "/api/uploadthing",
    createRouteHandler({
      router: uploadRouter,
    }),
  );

  /** API Routes */
  app.use("/api/me", authMiddleware, getMe);
  app.use("/api", authMiddleware, commentsRouter);
  app.use("/api", authMiddleware, tripImagesRouter);
  app.use("/api", authMiddleware, tripInvitationsRouter);
  app.use("/api/users", authMiddleware, followRouter);
  app.use("/api/users", authMiddleware, discoverUsers);
  app.use("/api/notifications", authMiddleware, notificationsRoutes);
  app.use("/api", authMiddleware, tripsRouter);

  /** Global Error Handler Middleware */
  app.use(errorHandler);

  return app;
}
