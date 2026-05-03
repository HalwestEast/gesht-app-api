import express from "express";
import {
  addTripImage,
  deleteTripImage,
} from "../controllers/tripImagesController.ts";

const router = express.Router();

router.post("/trips/:tripId/images", addTripImage);
router.delete("/trips/:tripId/images/:imageId", deleteTripImage);

export default router;
