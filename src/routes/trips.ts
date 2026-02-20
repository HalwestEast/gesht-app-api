import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { validate } from "../middleware/validate.js";
import { TripSchema } from "../schemas/tripSchema.js";
import {
  createTrip,
  deleteTrip,
  getTrips,
  getTripById,
  updateTripById,
  getInviteUsers,
  removeTripMember,
  removeTrip,
  leaveTrip,
} from "../controllers/tripsController.js";
import {
  getTripsDiary,
  addTripToDiary,
  deleteDiaryEntry,
} from "../controllers/tripsDiaryController.ts";

const router = express.Router();

router.get("/trips", authMiddleware, getTrips);
router.post("/trips", authMiddleware, validate(TripSchema), createTrip);
router.post("/trips/:tripId/remove", authMiddleware, removeTrip);
router.get("/trips/diary", authMiddleware, getTripsDiary);
router.post("/trips/:id/diary", authMiddleware, addTripToDiary);
router.delete("/trips/diary/:diaryId", authMiddleware, deleteDiaryEntry);
router.delete("/trips/:id", authMiddleware, deleteTrip);
router.post("/trips/:id/leave", authMiddleware, leaveTrip);
router.get("/trips/:id", authMiddleware, getTripById);
router.patch("/trips/:id", authMiddleware, updateTripById);
router.get("/trips/:id/invite-users", authMiddleware, getInviteUsers);
router.delete(
  "/trips/:tripId/members/:memberId",
  authMiddleware,
  removeTripMember,
);

export default router;
