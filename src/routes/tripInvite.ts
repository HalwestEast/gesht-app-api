import express from "express";
import {
  getInvites,
  sendInvite,
  respondInvite,
} from "../controllers/tripInviteController.js";

const router = express.Router();

/** GET INVITES */
router.get("/invites", getInvites);

/** POST Send an invite to a user */
router.post("/trips/:tripId/invite", sendInvite);

/** POST Accept or reject an invite */
router.post("/invites/:inviteId/respond", respondInvite);

export default router;
