import { Router } from "express";
import {
  getNotifications,
  issueLiveTicket,
  markNotificationRead,
} from "../controllers/notificationsController.js";

const router = Router();

router.get("/", getNotifications);
router.post("/live-ticket", issueLiveTicket);
router.patch("/:id/read", markNotificationRead);

export default router;
