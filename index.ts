/** Node.js entry point (npm run dev / npm start). The Cloudflare Workers entry is worker.ts. */
import "dotenv/config";
import { createApp } from "./src/app.ts";

const PORT = process.env.PORT || 5000;

createApp()
  .listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  })
  .on("error", (error) => {
    throw new Error(error.message);
  });
