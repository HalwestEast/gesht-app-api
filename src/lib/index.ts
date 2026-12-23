import { AsyncLocalStorage } from "node:async_hooks";
import { drizzle } from "drizzle-orm/neon-serverless";
import { Pool } from "@neondatabase/serverless";
import * as schema from "../db/schema/index.ts";

/** Create a database client together with the connection pool behind it. */
export function createDb(connectionString = process.env.DATABASE_URL) {
  const pool = new Pool({ connectionString });
  return { db: drizzle(pool, { schema }), pool };
}

export type Database = ReturnType<typeof createDb>["db"];

/** Holds the per-request database set by middleware/requestDb.ts (Cloudflare Workers). */
const requestDb = new AsyncLocalStorage<Database>();

/** Run `fn` so that every use of `db` inside it goes to `database`. */
export function runWithDb<T>(database: Database, fn: () => T): T {
  return requestDb.run(database, fn);
}

/** One shared database for the long-running Node server, created on first use. */
let sharedDb: Database | undefined;

function currentDb(): Database {
  const scoped = requestDb.getStore();
  if (scoped) return scoped;
  sharedDb ??= createDb().db;
  return sharedDb;
}

/**
 * The database used across the app. It points to the current request's
 * database when one is set (Workers), otherwise to the shared one (Node).
 */
export const db = new Proxy({} as Database, {
  get(_target, prop) {
    const real = currentDb();
    const value = Reflect.get(real, prop, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
  has(_target, prop) {
    return Reflect.has(currentDb(), prop);
  },
});
