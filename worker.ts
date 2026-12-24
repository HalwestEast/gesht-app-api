/** Cloudflare Workers entry point (npm run cf:dev / npm run cf:deploy). The Node entry is index.ts. */
import { handleAsNodeRequest } from "cloudflare:node";
import { createApp } from "./src/app.ts";
import { setLivePublisher } from "./src/realtime/livePublisher.ts";
import {
  LIVE_NOTIFICATIONS_PATH,
  handleLiveNotificationsSocket,
  publishToNotificationHub,
} from "./src/realtime/cloudflare/liveConnections.ts";

// Durable Object classes must be exported from the main module (see wrangler.jsonc).
export { NotificationHub } from "./src/realtime/cloudflare/NotificationHub.ts";

// Virtual port: it only connects app.listen() to handleAsNodeRequest below.
const PORT = 3000;

createApp({ rateLimit: false, requestScopedDb: true }).listen(PORT);

// New notifications and comment changes are pushed to each recipient's NotificationHub.
setLivePublisher(publishToNotificationHub);

export default {
  fetch(request, env, ctx) {
    // Live notification sockets skip Express: a Worker request can't keep a
    // connection open for later requests to write to, so the user's Durable
    // Object takes it over.
    if (new URL(request.url).pathname === LIVE_NOTIFICATIONS_PATH) {
      return handleLiveNotificationsSocket(request, env);
    }

    return handleAsNodeRequest(PORT, request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
