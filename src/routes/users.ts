import express from "express";
import {
  discoverUsers,
  findUserByUsername,
  getUserProfile,
  searchUsers,
} from "../controllers/usersController.js";

const router = express.Router();

router.get("/discover", discoverUsers);
router.get("/search", searchUsers);
/** Exact username lookup. Kept for the current frontend; new code should use /search. */
router.get("/find", findUserByUsername);
router.get("/:username/profile", getUserProfile);

export default router;
