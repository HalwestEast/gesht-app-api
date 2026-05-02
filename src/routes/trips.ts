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
import {
  getTripResponsibilities,
  assignResponsibility,
  removeResponsibility,
  updateResponsibility,
} from "../controllers/Tripresponsibilitiescontroller.ts";
import { getTripTags, updateTripTags } from "../controllers/tagsController.ts";
import { createTagsSchema } from "../schemas/createTagsSchema.ts";

const router = express.Router();

/* NOTE: Static routes must be defined before dynamic routes **/

/** Trips */
router.get("/trips", authMiddleware, getTrips);
router.post("/trips", authMiddleware, validate(TripSchema), createTrip);

/** Diary */
router.get("/trips/diary", authMiddleware, getTripsDiary);
router.delete("/trips/diary/:diaryId", authMiddleware, deleteDiaryEntry);

/** Trips by ID */
router.get("/trips/:id", authMiddleware, getTripById);
router.patch("/trips/:id", authMiddleware, updateTripById);
router.delete("/trips/:id", authMiddleware, deleteTrip);
router.post("/trips/:id/leave", authMiddleware, leaveTrip);
router.post("/trips/:id/diary", authMiddleware, addTripToDiary);

/** Members */
router.get("/trips/:id/invite-users", authMiddleware, getInviteUsers);
router.delete(
  "/trips/:tripId/members/:memberId",
  authMiddleware,
  removeTripMember,
);
router.post("/trips/:tripId/remove", authMiddleware, removeTrip);

/** Responsibilities */
router.get(
  "/trips/:id/responsibilities",
  authMiddleware,
  getTripResponsibilities,
);
router.post(
  "/trips/:id/responsibilities",
  authMiddleware,
  assignResponsibility,
);
router.patch(
  "/trips/:id/responsibilities/:responsibilityId",
  authMiddleware,
  updateResponsibility,
);
router.delete(
  "/trips/:id/responsibilities/:responsibilityId",
  authMiddleware,
  removeResponsibility,
);

/** Tags */
router.get("/trips/:tripId/tags", authMiddleware, getTripTags);
router.put(
  "/trips/:tripId/tags",
  authMiddleware,
  validate(createTagsSchema),
  updateTripTags,
);
export default router;
