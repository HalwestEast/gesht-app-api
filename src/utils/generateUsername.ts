import { db } from "../lib/index.ts";

// Generated usernames must pass Better Auth's username plugin rules (src/utils/auth.ts):
// only a-z, 0-9, "_" and ".", 3–30 characters, stored lowercase.
const BASE_MAX_LENGTH = 20; // leaves room for a "_1234" style suffix
const FALLBACK_BASE = "traveler";

/**
 * Turns a display name into a valid username base, e.g. "Hêmin Ali" → "hemin_ali".
 * Names with no Latin letters (e.g. Arabic or Kurdish script) fall back to "traveler".
 * The email is never used, so a username never reveals part of someone's email address.
 */
export function toUsernameBase(name: string | null | undefined): string {
  const base = (name ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // drop accents: ê → e
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_.]/g, "")
    .replace(/[_.]{2,}/g, "_")
    .replace(/^[_.]+|[_.]+$/g, "")
    .slice(0, BASE_MAX_LENGTH)
    .replace(/[_.]+$/g, "");

  return base.length >= 3 ? base : FALLBACK_BASE;
}

async function isTaken(username: string): Promise<boolean> {
  const existing = await db.query.user.findFirst({
    where: (u, { eq }) => eq(u.username, username),
    columns: { id: true },
  });
  return existing !== undefined;
}

/** A username built from the display name that no one is using yet. */
export async function generateUniqueUsername(
  name: string | null | undefined,
): Promise<string> {
  const base = toUsernameBase(name);
  if (!(await isTaken(base))) return base;

  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = `${base}_${Math.floor(1000 + Math.random() * 9000)}`;
    if (!(await isTaken(candidate))) return candidate;
  }

  return `${base}_${crypto.randomUUID().slice(0, 8)}`;
}
