/**
 * Pushes new notifications to users who are online, as they happen.
 *
 * Postgres stays the source of truth: notifications are saved exactly as
 * before, and this only *also* sends a copy to the recipient's open
 * connections. If that fails, nothing is lost: the client sees the
 * notification on its next GET /api/notifications.
 *
 * How the copy is delivered depends on where the app runs. worker.ts plugs in
 * Cloudflare Durable Objects (src/realtime/cloudflare/). The Node server plugs
 * in nothing, so there publishNotifications() does nothing.
 */
import { findNotificationsForClient } from "../controllers/notificationsController.ts";

/** Sends one message to every open live connection of one user. */
export type LivePublisher = (userId: string, message: string) => void;

let publisher: LivePublisher | undefined;

/** Called once by the entry point that supports live connections (worker.ts). */
export function setLivePublisher(fn: LivePublisher) {
  publisher = fn;
}

/**
 * Sends newly created notifications to their recipients' live connections.
 * Each one arrives as `{ "type": "notification.created", "data": <notification> }`,
 * where `data` has the same shape as an item of GET /api/notifications.
 *
 * Call it AFTER the transaction that inserted them has committed (so nobody
 * hears about something that was rolled back), and before sending the
 * response (it reads the database). It never throws.
 */
export async function publishNotifications(
  created: { id: number }[],
): Promise<void> {
  if (!publisher || created.length === 0) return;

  try {
    const shaped = await findNotificationsForClient(created.map((n) => n.id));

    for (const notification of shaped) {
      publisher(
        notification.recipientId,
        JSON.stringify({ type: "notification.created", data: notification }),
      );
    }
  } catch (err) {
    console.error("[live] failed to publish notifications:", err);
  }
}
