import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import {
  discoverUsers,
  findUserByUsername,
  getUserProfile,
} from "../controllers/usersController.js";

const router = express.Router();

router.get("/discover", authMiddleware, discoverUsers);
router.get("/find", authMiddleware, findUserByUsername);
router.get("/:username/profile", authMiddleware, getUserProfile);

export default router;
