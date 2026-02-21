import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "../lib/index.ts";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
  }),

  emailAndPassword: {
    enabled: true,
  },

  trustedOrigins: ["http://localhost:3000", "http://localhost:5000"],

  cookies: {
    sessionToken: {
      attributes: {
        httpOnly: true,
        sameSite: "none",
        secure: true,
      },
    },
  },
});
