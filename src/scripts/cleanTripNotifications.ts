/**
 * One-off fix: delete old notifications about trips that were deleted, or that
 * the recipient is no longer part of. The controllers now do this when a trip
 * is deleted or someone leaves; this cleans up what was left from before.
 * Safe to run more than once.
 *
 *   npm run db:clean-trip-notifications -- --dry-run   # only show what would change
 *   npm run db:clean-trip-notifications                # apply
 */
import { inArray, sql } from "drizzle-orm";
import { createDb } from "../lib/index.ts";
import {
  notifications,
  tripInvitations,
  tripMembers,
  trips,
} from "../db/schema/index.ts";

const dryRun = process.argv.includes("--dry-run");
const { db, pool } = createDb();

/** The recipient neither created the trip nor is a member of it. */
const recipientNotInTrip = sql`(
  ${trips.createdBy} <> ${notifications.recipientId}
  and not exists (
    select 1 from ${tripMembers}
    where ${tripMembers.tripId} = ${trips.id}
      and ${tripMembers.userId} = ${notifications.recipientId}
  )
)`;

/**
 * Why a notification should go, or null to keep it.
 * - "You were removed" is kept while the trip exists: it is meant for someone
 *   who is no longer a member.
 * - Pending and rejected invitations are kept while the trip exists: that
 *   person never joined, so they didn't leave.
 * - An invitation row only disappears when its trip is deleted or a member is
 *   removed, so a notification without one points to nothing.
 */
const reason = sql<string | null>`case
  when ${notifications.entityType} = 'trip' then (
    case
      when not exists (
        select 1 from ${trips}
        where ${trips.id}::text = ${notifications.entityId}
          and ${trips.deletedAt} is null
      ) then 'trip deleted'
      when ${notifications.type} <> 'trip_member_removed' and exists (
        select 1 from ${trips}
        where ${trips.id}::text = ${notifications.entityId}
          and ${recipientNotInTrip}
      ) then 'no longer in trip'
    end
  )
  when ${notifications.entityType} = 'trip_invitation' then (
    case
      when not exists (
        select 1 from ${tripInvitations}
        where ${tripInvitations.id}::text = ${notifications.entityId}
      ) then 'invitation gone'
      when exists (
        select 1 from ${tripInvitations}
        join ${trips} on ${trips.id} = ${tripInvitations.tripId}
        where ${tripInvitations.id}::text = ${notifications.entityId}
          and ${trips.deletedAt} is not null
      ) then 'trip deleted'
      when exists (
        select 1 from ${tripInvitations}
        join ${trips} on ${trips.id} = ${tripInvitations.tripId}
        where ${tripInvitations.id}::text = ${notifications.entityId}
          and ${tripInvitations.status} = 'accepted'
          and ${recipientNotInTrip}
      ) then 'no longer in trip'
    end
  )
end`;

try {
  await db.transaction(async (tx) => {
    const stale = await tx
      .select({
        id: notifications.id,
        type: notifications.type,
        // Nested on purpose: Drizzle drops table names from the columns of a
        // top-level sql`` in a single-table select, making "id" ambiguous
        reason: sql<string | null>`${reason}`,
      })
      .from(notifications)
      .where(sql`${reason} is not null`);

    console.log(
      `${stale.length} old trip notification(s)${dryRun ? " (dry run, nothing deleted)" : ""}`,
    );

    const counts = new Map<string, number>();
    for (const row of stale) {
      const key = `${row.type}, ${row.reason}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    for (const [key, count] of counts) console.log(`  ${key}: ${count}`);

    if (!dryRun && stale.length > 0) {
      const deleted = await tx
        .delete(notifications)
        .where(
          inArray(
            notifications.id,
            stale.map((row) => row.id),
          ),
        )
        .returning({ id: notifications.id });
      console.log(`Deleted ${deleted.length}`);
    }
  });
} finally {
  await pool.end();
}
