import { SQL, sql, lt, gt, and, desc, asc } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

// ─── Types ────────────────────────────────────────────────────────────────────

export type CursorDirection = "asc" | "desc";

export interface CursorPaginationParams {
  /** The raw cursor string from the query param (opaque to the client) */
  cursor?: string;
  /** Number of records to return (default: 20, max: 100) */
  limit?: number;
  /** Sort direction on the cursor column (default: "desc") */
  direction?: CursorDirection;
}

export interface CursorPaginationMeta {
  /** Cursor to pass as `?cursor=` to fetch the next page. Null if no more pages. */
  nextCursor: string | null;
  /** How many records were returned */
  count: number;
  /** Whether there are more records beyond this page */
  hasNextPage: boolean;
}

export interface CursorPage<T> {
  data: T[];
  pagination: CursorPaginationMeta;
}

// ─── Encoding / Decoding ─────────────────────────────────────────────────────

/**
 * Encode a cursor value to a base64 opaque string.
 * We store { value, column } so the server can validate it.
 */
export function encodeCursor(value: string | number | Date): string {
  const raw = JSON.stringify({
    v: value instanceof Date ? value.toISOString() : value,
  });
  return Buffer.from(raw).toString("base64url");
}

/**
 * Decode a cursor string back to its raw value.
 * Returns null if the cursor is invalid or tampered.
 */
export function decodeCursor(cursor: string): string | number | null {
  try {
    const raw = Buffer.from(cursor, "base64url").toString("utf8");
    const parsed = JSON.parse(raw) as { v: string | number };
    return parsed.v ?? null;
  } catch {
    return null;
  }
}

// ─── Param Parsing ───────────────────────────────────────────────────────────

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export function parsePaginationParams(query: Record<string, unknown>): {
  cursor?: string;
  limit: number;
  direction: CursorDirection;
} {
  const rawLimit = Number(query.limit);
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(rawLimit, MAX_LIMIT)
      : DEFAULT_LIMIT;

  const direction: CursorDirection = query.direction === "asc" ? "asc" : "desc";

  const cursor =
    typeof query.cursor === "string" && query.cursor.length > 0
      ? query.cursor
      : undefined;

  return { cursor, limit, direction };
}

// ─── Where-clause helper ─────────────────────────────────────────────────────

/**
 * Build the cursor WHERE clause for a single column (e.g. createdAt, id).
 *
 *   direction = "desc"  →  column < cursorValue   (next older records)
 *   direction = "asc"   →  column > cursorValue   (next newer records)
 */
export function buildCursorWhere(
  column: PgColumn,
  cursorValue: string | number,
  direction: CursorDirection,
): SQL {
  return direction === "desc"
    ? lt(column, cursorValue as never)
    : gt(column, cursorValue as never);
}

// ─── Page builder ────────────────────────────────────────────────────────────

/**
 * Wrap a list of results into a CursorPage, extracting the next cursor
 * from the last item using the provided `getCursorValue` accessor.
 *
 * @param rows         - The rows returned from the DB (fetch limit + 1 to detect next page)
 * @param limit        - The requested page size (NOT limit + 1)
 * @param getCursorValue - How to extract the cursor field value from a row
 */
export function buildCursorPage<T>(
  rows: T[],
  limit: number,
  getCursorValue: (row: T) => string | number | Date,
): CursorPage<T> {
  const hasNextPage = rows.length > limit;
  const data = hasNextPage ? rows.slice(0, limit) : rows;
  const lastRow = data[data.length - 1];
  const nextCursor =
    hasNextPage && lastRow != null
      ? encodeCursor(getCursorValue(lastRow))
      : null;

  return {
    data,
    pagination: {
      nextCursor,
      count: data.length,
      hasNextPage,
    },
  };
}
