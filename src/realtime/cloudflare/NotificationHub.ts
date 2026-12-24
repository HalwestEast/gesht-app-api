/**
 * Workers only: import this folder from worker.ts, never from code the Node
 * server loads (`cloudflare:*` modules don't exist on Node).
 */
import { DurableObject } from "cloudflare:workers";

/**
 * A Durable Object that holds one user's live connections.
 *
 * There is one instance per user, named by user id (`getByName(userId)`), so
 * every tab and device that user has open connects to the same instance.
 * When a notification is created, or a comment changes on one of their trips,
 * the API calls `broadcast()` on the user's instance, and it sends the message
 * to each of their sockets.
 *
 * It stores nothing. The notifications and comments themselves are in Postgres.
 *
 * Sockets are accepted with the Hibernation API (`ctx.acceptWebSocket`):
 * while nothing is being sent, Cloudflare can evict the object from memory
 * (and stop billing for it) without closing the sockets, then wake it again
 * when a message arrives.
 */
export class NotificationHub extends DurableObject {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);

    // The client sends "ping" every ~30s so idle connections aren't dropped.
    // Cloudflare answers "pong" itself, without waking this object up.
    this.ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair("ping", "pong"),
    );
  }

  /** Accepts a WebSocket. The Worker has already checked who the user is. */
  override async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Sends `message` to every connection this user has open. Called over RPC. */
  broadcast(message: string): void {
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(message);
      } catch {
        // That socket is already closing; the others still get the message.
      }
    }
  }

  /** Clients only send "ping" (answered above), so other messages are ignored. */
  override webSocketMessage(): void {}

  override webSocketClose(ws: WebSocket, code: number, reason: string): void {
    try {
      // Finish the closing handshake. Can throw if it's already closed, or for
      // codes the client may not send back (1005/1006).
      ws.close(code, reason);
    } catch {
      // Already closed.
    }
  }
}
