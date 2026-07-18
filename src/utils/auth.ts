import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "../lib/index.ts";
import { bearer, username } from "better-auth/plugins";
import { seedDemoTrips } from "../seed/seedDemoTrips.ts";

const isProduction = process.env.NODE_ENV === "production";

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg" }),
  baseURL: process.env.BETTER_AUTH_URL,
  emailAndPassword: { enabled: true },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
      pkce: false,
    },
  },
  plugins: [bearer(), username()],
  user: {
    additionalFields: {
      bio: {
        type: "string",
        required: false,
        defaultValue: null,
      },
      location: {
        type: "string",
        required: false,
        defaultValue: null,
      },
    },
  },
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
      sameSite: isProduction ? "none" : "lax",
      secure: isProduction ? true : false,
      httpOnly: true,
      path: "/",
    },
  },
  databaseHooks: {
    session: {
      create: {
        after: async (session) => {
          try {
            await seedDemoTrips(session.userId);
          } catch (err) {
            console.error("[seed] failed:", err);
          }
        },
      },
    },
  },
});
