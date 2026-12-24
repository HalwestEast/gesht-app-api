/**
 * Workers only: import this folder from worker.ts, never from code the Node
 * server loads (`cloudflare:*` modules don't exist on Node).
 *
 * Connects the Worker to the NotificationHub Durable Objects: opening a live
 * connection, and sending messages to one.
 */
import { env, waitUntil } from "cloudflare:workers";
import { verifyLiveTicket } from "../liveTicket.ts";
import type { LivePublisher } from "../liveNotifications.ts";

/** Where the browser opens the WebSocket: `<url>?ticket=<ticket>`. */
export const LIVE_NOTIFICATIONS_PATH = "/api/notifications/live";

/**
 * Opens a live connection: checks the request, then hands the WebSocket to
 * the user's NotificationHub, which keeps it open.
 */
export async function handleLiveNotificationsSocket(
  request: Request,
  workerEnv: Env,
): Promise<Response> {
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return new Response("Expected a WebSocket upgrade", { status: 426 });
  }

  // Browsers don't apply CORS to WebSockets, so any website could try to open
  // one. Only accept connections opened by our frontend.
  if (request.headers.get("Origin") !== workerEnv.FRONTEND_URL) {
    return new Response("Origin not allowed", { status: 403 });
  }

  const ticket = new URL(request.url).searchParams.get("ticket");
  const userId = ticket ? await verifyLiveTicket(ticket) : null;
  if (!userId) {
    return new Response("Invalid or expired ticket", { status: 401 });
  }

  return workerEnv.NOTIFICATION_HUB.getByName(userId).fetch(request);
}

/**
 * The LivePublisher used on Workers (see setLivePublisher in worker.ts).
 *
 * `waitUntil` lets the response go out without waiting for delivery, while the
 * Worker keeps running until the message has reached the Durable Object.
 */
export const publishToNotificationHub: LivePublisher = (userId, message) => {
  const delivery = env.NOTIFICATION_HUB.getByName(userId)
    .broadcast(message)
    .catch((err: unknown) =>
      console.error(`[live] failed to reach hub of user ${userId}:`, err),
    );

  waitUntil(delivery);
};
