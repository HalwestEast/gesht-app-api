import express from "express";
import { validate } from "../middleware/validate.js";
import { TripPinSchema, TripSchema } from "../schemas/tripSchema.js";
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
import {
  AssignResponsibilitySchema,
  UpdateResponsibilitySchema,
} from "../schemas/responsibilitySchema.ts";

const router = express.Router();

/* NOTE: Static routes must be defined before dynamic routes **/

/** Trips */
router.get("/trips", getTrips);
router.post("/trips", validate(TripSchema), createTrip);

/** Diary */
router.get("/trips/diary", getTripsDiary);
router.delete("/trips/diary/:diaryId", deleteDiaryEntry);

/** Trips by ID */
router.get("/trips/:id", getTripById);
router.patch("/trips/:id", validate(TripPinSchema), updateTripById);
router.delete("/trips/:id", deleteTrip);
router.post("/trips/:id/leave", leaveTrip);
router.post("/trips/:id/diary", addTripToDiary);

/** Members */
router.get("/trips/:id/invite-users", getInviteUsers);
router.delete("/trips/:tripId/members/:memberId", removeTripMember);
router.post("/trips/:tripId/remove", removeTrip);

/** Responsibilities */
router.get("/trips/:id/responsibilities", getTripResponsibilities);
router.post(
  "/trips/:id/responsibilities",
  validate(AssignResponsibilitySchema),
  assignResponsibility,
);
router.patch(
  "/trips/:id/responsibilities/:responsibilityId",
  validate(UpdateResponsibilitySchema),
  updateResponsibility,
);
router.delete(
  "/trips/:id/responsibilities/:responsibilityId",
  removeResponsibility,
);

/** Tags */
router.get("/trips/:tripId/tags", getTripTags);
router.put("/trips/:tripId/tags", validate(createTagsSchema), updateTripTags);
export default router;
