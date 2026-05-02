import "dotenv/config";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "../db/schema/index.ts";

export const db = drizzle(process.env.DATABASE_URL!, { schema });
