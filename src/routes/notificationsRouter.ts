import { Router } from "express";
import {
  getNotifications,
  markNotificationRead,
} from "../controllers/notificationsController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const router = Router();

router.get("/", authMiddleware, getNotifications);
router.patch("/:id/read", authMiddleware, markNotificationRead);

export default router;
