import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.ts";
import { getTripTags, updateTripTags } from "../controllers/tagsController.ts";
import { validate } from "../middleware/validate.ts";
import { createTagsSchema } from "../schemas/createTagsSchema.ts";

const router = express.Router();

router.get("/:tripId/tags", authMiddleware, getTripTags);
router.put(
  "/:tripId/tags",
  authMiddleware,
  validate(createTagsSchema),
  updateTripTags,
);

export default router;
