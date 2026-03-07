import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import {
  discoverUsers,
  findUserByUsername,
} from "../controllers/usersController.js";

const router = express.Router();

router.get("/discover", authMiddleware, discoverUsers);
router.get("/find", authMiddleware, findUserByUsername);

export default router;
