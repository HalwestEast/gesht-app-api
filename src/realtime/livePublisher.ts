/**
 * How live messages leave the app. Used by liveNotifications.ts and
 * liveComments.ts.
 *
 * It depends on where the app runs: worker.ts plugs in Cloudflare Durable
 * Objects (src/realtime/cloudflare/). The Node server plugs in nothing, so
 * there nothing is sent.
 */

/** Sends one message to every open live connection of one user. */
export type LivePublisher = (userId: string, message: string) => void;

let publisher: LivePublisher | undefined;

/** Called once by the entry point that supports live connections (worker.ts). */
export function setLivePublisher(fn: LivePublisher) {
  publisher = fn;
}

/** The current publisher, or undefined where live connections aren't supported. */
export function getLivePublisher() {
  return publisher;
}
