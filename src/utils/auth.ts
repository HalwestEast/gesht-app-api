import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "../lib/index.ts";

const isProduction = process.env.NODE_ENV === "production";

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg" }),

  emailAndPassword: { enabled: true },

  trustedOrigins: [
    "http://localhost:3000",
    "http://localhost:5000",
    process.env.API_URL!,
  ],

  session: {
    name: "better-auth.session_token",
    maxAge: 60 * 60 * 24 * 7,
    freshAge: 60 * 60,
    cookieAttributes: {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      path: "/",
    },
  },
});
