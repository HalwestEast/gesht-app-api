import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.ts";
import {
  addTripImage,
  deleteTripImage,
} from "../controllers/tripImagesController.ts";

const router = express.Router();

router.post("/trips/:tripId/images", authMiddleware, addTripImage);
router.delete(
  "/trips/:tripId/images/:imageId",
  authMiddleware,
  deleteTripImage,
);

export default router;
