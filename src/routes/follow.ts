import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import {
  followUser,
  getFollowers,
  getFollowing,
  unfollowUser,
} from "../controllers/followController.js";

const router = express.Router();

router.get("/following", getFollowing);
router.get("/followers", getFollowers);
router.post("/follow", followUser);
router.delete("/unfollow", unfollowUser);

export default router;
