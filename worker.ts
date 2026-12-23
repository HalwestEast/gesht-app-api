/** Cloudflare Workers entry point (npm run cf:dev / npm run cf:deploy). The Node entry is index.ts. */
import { httpServerHandler } from "cloudflare:node";
import { createApp } from "./src/app.ts";

// Virtual port: it only connects app.listen() to httpServerHandler below.
const PORT = 3000;

createApp({ rateLimit: false, requestScopedDb: true }).listen(PORT);

export default httpServerHandler({ port: PORT });
