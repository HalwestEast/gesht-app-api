import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware.ts";
import {
  getTripComments,
  createComment,
  updateComment,
  deleteComment,
} from "../controllers/commentsController.ts";

const router = Router();

router.get("/trips/:tripId/comments", getTripComments);
router.post("/trips/:tripId/comments", createComment);
router.put("/trips/:tripId/comments/:commentId", updateComment);
router.delete("/trips/:tripId/comments/:commentId", deleteComment);

export default router;
