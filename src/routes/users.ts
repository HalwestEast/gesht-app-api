import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { discoverUsers } from "../controllers/usersController.js";

const router = express.Router();

router.get("/discover", authMiddleware, discoverUsers);

export default router;
