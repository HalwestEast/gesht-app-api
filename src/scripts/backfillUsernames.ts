/**
 * One-off fix: give a username to every user who has none (accounts created with
 * Google before usernames were generated automatically, and the demo user).
 * Safe to run more than once.
 *
 *   npm run db:backfill-usernames -- --dry-run   # only show what would change
 *   npm run db:backfill-usernames                # apply
 */
import { and, eq, isNull } from "drizzle-orm";
import { createDb, runWithDb } from "../lib/index.ts";
import { user } from "../db/schema/index.ts";
import { generateUniqueUsername } from "../utils/generateUsername.ts";

const dryRun = process.argv.includes("--dry-run");
const { db, pool } = createDb();

try {
  await runWithDb(db, async () => {
    const missing = await db
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(isNull(user.username));

    console.log(
      `${missing.length} user(s) without a username${dryRun ? " (dry run, nothing saved)" : ""}`,
    );

    // Each username is saved before the next one is generated, so they stay unique.
    // (In a dry run nothing is saved, so two users with the same name may show the same suggestion.)
    for (const row of missing) {
      const username = await generateUniqueUsername(row.name);

      if (!dryRun) {
        await db
          .update(user)
          .set({ username, displayUsername: username })
          .where(and(eq(user.id, row.id), isNull(user.username)));
      }
      console.log(`  ${row.id} → ${username}`);
    }
  });
} finally {
  await pool.end();
}
