import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import {
  getInvites,
  sendInvite,
  respondInvite,
} from "../controllers/tripInviteController.js";

const router = express.Router();

/** GET INVITES */
router.get("/invites", authMiddleware, getInvites);

/** POST Send an invite to a user */
router.post("/trips/:tripId/invite", authMiddleware, sendInvite);

/** POST Accept or reject an invite */
router.post("/invites/:inviteId/respond", authMiddleware, respondInvite);

export default router;
