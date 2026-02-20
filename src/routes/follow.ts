import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import {
  followUser,
  getFollowers,
  getFollowing,
  unfollowUser,
} from "../controllers/followController.js";

const router = express.Router();

router.get("/following", authMiddleware, getFollowing);
router.get("/followers", authMiddleware, getFollowers);
router.post("/follow", authMiddleware, followUser);
router.delete("/unfollow", authMiddleware, unfollowUser);

export default router;
