/**
 * Short-lived tickets for opening the live notifications WebSocket.
 *
 * The login cookie lives on the frontend's domain (gesht.vercel.app), but the
 * WebSocket connects straight to the Worker's domain, so the browser doesn't
 * send the cookie there. Instead the frontend calls
 * POST /api/notifications/live-ticket (where the cookie works), gets a ticket,
 * and puts it in the WebSocket URL.
 *
 * A ticket is `<payload>.<signature>`: the payload names one user and an
 * expiry time, and the signature is an HMAC made with BETTER_AUTH_SECRET, so
 * nobody can create or change a ticket without that secret. It only lasts a
 * minute because it travels in a URL, and URLs can end up in logs.
 */

const TICKET_TTL_SECONDS = 60;

/** Signed together with the payload, so these signatures can't be mistaken for any other use of the secret. */
const SIGNING_CONTEXT = "gesht-live-ticket:";

const encoder = new TextEncoder();

async function getSigningKey() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");

  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

/** Create a ticket that lets `userId` open the live connection for the next minute. */
export async function createLiveTicket(userId: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + TICKET_TTL_SECONDS;
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, exp: expiresAt }),
  ).toString("base64url");

  const signature = await crypto.subtle.sign(
    "HMAC",
    await getSigningKey(),
    encoder.encode(SIGNING_CONTEXT + payload),
  );

  return {
    ticket: `${payload}.${Buffer.from(signature).toString("base64url")}`,
    expiresAt,
  };
}

/** Return the user id inside a valid, unexpired ticket, or null for anything else. */
export async function verifyLiveTicket(ticket: string): Promise<string | null> {
  const [payload, signature, ...rest] = ticket.split(".");
  if (!payload || !signature || rest.length > 0) return null;

  const isValid = await crypto.subtle.verify(
    "HMAC",
    await getSigningKey(),
    Buffer.from(signature, "base64url"),
    encoder.encode(SIGNING_CONTEXT + payload),
  );
  if (!isValid) return null;

  try {
    const { sub, exp } = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    if (typeof sub !== "string" || typeof exp !== "number") return null;
    if (exp < Date.now() / 1000) return null;
    return sub;
  } catch {
    return null;
  }
}
