import express from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { successResponse, errorResponse } from "../utils/responses.js";
import { user as users } from "../db/schema/index.js";
import { eq } from "drizzle-orm";
import { validate } from "../middleware/validate.js";
import { SignInSchema, SignUpSchema } from "../schemas/authSchema.js";
import { db } from "../lib/index.ts";

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error("Missing JWT_SECRET environment variable");
}

/**  SIGN UP */
router.post("/signup", validate(SignUpSchema), async (req, res) => {
  try {
    const { email, password } = req.body;
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.email, email));
    if (existing.length > 0) {
      return errorResponse(res, 400, "User already exists");
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const inserted = await db
      .insert(users)
      .values({ email, password: hashedPassword, name: req.body.name })
      .returning();
    const user = inserted[0];
    if (!user) {
      return errorResponse(res, 500, "Failed to create user");
    }

    const token = jwt.sign({ userId: user.id }, JWT_SECRET, {
      expiresIn: "7d",
    });

    return successResponse(res, {
      message: "User created successfully",
      data: { userId: user.id, token },
    });
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to sign up");
  }
});

/**  SIGN IN */
router.post("/signin", validate(SignInSchema), async (req, res) => {
  try {
    const { email, password } = req.body;

    const found = await db.select().from(users).where(eq(users.email, email));
    const user = found[0];
    if (!user) return errorResponse(res, 401, "Invalid credentials");

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return errorResponse(res, 401, "Invalid credentials");

    const token = jwt.sign({ userId: user.id }, JWT_SECRET, {
      expiresIn: "7d",
    });

    return successResponse(res, {
      message: "Signed in successfully",
      token,
    });
  } catch (err) {
    console.error(err);
    return errorResponse(res, 500, "Failed to sign in");
  }
});

export default router;
