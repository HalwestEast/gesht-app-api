import type { RequestHandler } from "express";
import { createDb, runWithDb } from "../lib/index.ts";

/**
 * Gives each request its own database connection.
 *
 * Needed on Cloudflare Workers, where a Neon (WebSocket) connection cannot be
 * reused across requests. While this request is handled, every `db` imported
 * from src/lib/index.ts uses this connection. It is closed when the response ends.
 */
export const requestScopedDb: RequestHandler = (_req, res, next) => {
  const { db, pool } = createDb();

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    pool.end().catch((err) => console.error("[db] failed to close pool:", err));
  };
  res.once("finish", close);
  res.once("close", close);

  runWithDb(db, () => next());
};
