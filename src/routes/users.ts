import express from "express";
import {
  discoverUsers,
  findUserByUsername,
  getUserProfile,
} from "../controllers/usersController.js";

const router = express.Router();

router.get("/discover", discoverUsers);
router.get("/find", findUserByUsername);
router.get("/:username/profile", getUserProfile);

export default router;
