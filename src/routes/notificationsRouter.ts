import { Router } from "express";
import {
  getNotifications,
  markNotificationRead,
} from "../controllers/notificationsController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const router = Router();

router.get("/", getNotifications);
router.patch("/:id/read", markNotificationRead);

export default router;
