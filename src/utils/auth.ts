import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "../lib/index.ts";
import { bearer, username } from "better-auth/plugins";

const isProduction = process.env.NODE_ENV === "production";

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg" }),
  emailAndPassword: { enabled: true },
  plugins: [bearer(), username()],
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
    },
  },

  trustedOrigins: [
    "http://localhost:3000",
    "http://localhost:5000",
    process.env.FRONTEND_URL!,
  ],
  advanced: {
    defaultCookieAttributes: {
      domain: isProduction ? process.env.API_URL : "localhost",
      sameSite: isProduction ? "none" : "lax",
      secure: isProduction ? true : undefined,
    },
  },
});
