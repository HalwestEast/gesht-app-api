import express from "express";
import cors from "cors";
import { errorHandler } from "./src/middleware/errorHandler.js";
/* Middleware */
import { authMiddleware } from "./src/middleware/authMiddleware.js";
/* Routes */
import tripsRouter from "./src/routes/trips.js";
import tripInvitationsRouter from "./src/routes/tripInvite.js";
import followRouter from "./src/routes/follow.js";
import tripImagesRouter from "./src/routes/tripImages.js";
import discoverUsers from "./src/routes/users.js";
import notificationsRoutes from "./src/routes/notificationsRouter.js";
import commentsRouter from "./src/routes/commentsRouter.ts";
import tagsRoutes from "./src/routes/tags.js";
import { getMe } from "./src/routes/me.ts";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./src/utils/auth.ts";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { createRouteHandler } from "uploadthing/express";
import { uploadRouter } from "./src/lib/uploadthing.ts";

const PORT = process.env.PORT || 5000;

const app = express();

app.use(helmet());

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
});
app.use("/api", limiter);

app.use(
  cors({
    origin: process.env.FRONTEND_URL,
    credentials: true,
    maxAge: 86400,
  }),
);

/* BetterAuth auth endpoints */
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
app.use("/api/trips", tagsRoutes);
app.use("/api", authMiddleware, tripInvitationsRouter);
app.use("/api/users", authMiddleware, followRouter);
app.use("/api/users", authMiddleware, discoverUsers);
app.use("/api/notifications", notificationsRoutes);
app.use("/api", authMiddleware, tripsRouter);

/** Global Error Handler Middleware */
app.use(errorHandler);

/** Server */
app
  .listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  })
  .on("error", (error) => {
    throw new Error(error.message);
  });
