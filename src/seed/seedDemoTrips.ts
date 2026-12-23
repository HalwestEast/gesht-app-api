import { and, eq } from "drizzle-orm";
import { db } from "../lib/index.ts";
import {
  trips,
  tripMembers,
  tags,
  tripsToTags,
  comments,
  mentions,
  tripInvitations,
  notifications,
  user,
} from "../db/schema/index.js";

// ---------------------------------------------------------------------------
// The demo buddy — a permanent fake user who comments on and invites
// new users to trips. Created once, reused for every signup.
// ---------------------------------------------------------------------------

const DEMO_BUDDY = {
  id: "demo-buddy-aria",
  name: "Ari (Travel Buddy)",
  // Inserted directly (not through Better Auth), so the username hook in
  // src/utils/auth.ts doesn't run for this user. Set it here instead.
  username: "ari_travel_buddy",
  displayUsername: "ari_travel_buddy",
  email: "ari.demo@example.com",
  emailVerified: true,
  image: "https://api.dicebear.com/10.x/notionists/svg?glassesVariant=variant09&eyesVariant=variant01&mouthProbability=81&mouthVariant=variant14&seed=Felix",
} as const;

async function ensureDemoBuddy(): Promise<void> {
  await db
    .insert(user)
    .values({
      ...DEMO_BUDDY,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .onConflictDoNothing();
}

// ---------------------------------------------------------------------------
// Demo data — dates are relative to "now" so the demo never looks stale.
// ---------------------------------------------------------------------------

function daysFromNow(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(9, 0, 0, 0);
  return d;
}

const ERBIL_TRIP = {
  title: "🏰 Erbil Heritage Trip (Demo)",
  description:
    "A sample trip to show you how the app works! Explore one of the " +
    "world's oldest continuously inhabited cities, the ancient Citadel, " +
    "the Qaysari Bazaar, and Kurdish food and hospitality. Check out the " +
    "tags, members, and comments below, everything here is editable. " +
    "Feel free to delete this trip and plan your own adventure.",
  destination: "Erbil (Hewlêr), Kurdistan Region, Iraq",
  destinationLat: "36.1911800",
  destinationLng: "44.0091900",
  startDate: daysFromNow(21),
  endDate: daysFromNow(26),
};

// Aria's trip that the new user has ALREADY JOINED (accepted invitation) —
// demonstrates the collaborative planning state.
const KYOTO_TRIP = {
  title: "⛩️ Kyoto Dream Trip (Demo)",
  description:
    "A trip you've joined! Aria invited you and you accepted, now you're " +
    "planning it together: temples, the Fushimi Inari gates, tea houses, " +
    "and old streets of Gion. No dates locked in yet, this is where you'd " +
    "brainstorm with friends before committing.",
  destination: "Kyoto, Japan",
  destinationLat: "35.0116363",
  destinationLng: "135.7680294",
  startDate: null,
  endDate: null,
};

// Trip owned by the demo buddy, used to send the new user an invitation.
const BUDDY_TRIP = {
  title: "🏛️ Rome Long Weekend",
  description:
    "The Colosseum at golden hour, pasta in Trastevere, and a coin in the " +
    "Trevi Fountain. You've been invited, accept to join the planning!",
  destination: "Rome, Italy",
  destinationLat: "41.9027835",
  destinationLng: "12.4963655",
  startDate: daysFromNow(45),
  endDate: daysFromNow(48),
};

// Personal tags created for the new user (tags are per-user in this schema).
const DEMO_TAG_NAMES = ["city break", "food", "history", "culture"];

// ---------------------------------------------------------------------------
// Seeder
// ---------------------------------------------------------------------------

/**
 * Seeds demo trips, tags, comments, and a pending invitation for a user.
 *
 * Safe to call on EVERY session creation (login): it checks whether this
 * user was already seeded and returns immediately if so. Any invitation
 * from the demo buddy — pending, accepted, or rejected — marks the user
 * as seeded, so demo data is created exactly once per user.
 */
export async function seedDemoTrips(userId: string): Promise<void> {
  const MAX_ATTEMPTS = 2;
  const RETRY_DELAY_MS = 500;

  // Idempotency guard: already seeded? (cheap indexed lookup)
  const alreadySeeded = await db
    .select({ id: tripInvitations.id })
    .from(tripInvitations)
    .where(
      and(
        eq(tripInvitations.invitedBy, DEMO_BUDDY.id),
        eq(tripInvitations.invitedUserId, userId),
      ),
    )
    .limit(1);

  if (alreadySeeded.length > 0) return;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      await ensureDemoBuddy();

      await db.transaction(async (tx) => {
        // ------------------------------------------------------------------
        // 1a. Trip the user CREATED (they're admin)
        // ------------------------------------------------------------------
        const [erbil] = await tx
          .insert(trips)
          .values({ ...ERBIL_TRIP, createdBy: userId })
          .returning({ id: trips.id });

        // ------------------------------------------------------------------
        // 1b. Trip the user JOINED — created by Aria, user is a member,
        //     with an already-accepted invitation in the history.
        // ------------------------------------------------------------------
        const [kyoto] = await tx
          .insert(trips)
          .values({ ...KYOTO_TRIP, createdBy: DEMO_BUDDY.id })
          .returning({ id: trips.id });

        if (!erbil || !kyoto) throw new Error("Failed to insert demo trips");

        await tx.insert(tripMembers).values([
          // Erbil: user is admin (same role your createTrip controller
          // assigns to creators); Aria tags along as a regular member.
          { tripId: erbil.id, userId, role: "admin" },
          { tripId: erbil.id, userId: DEMO_BUDDY.id, role: "member" },
          // Kyoto: Aria is admin, the user already joined as a member.
          { tripId: kyoto.id, userId: DEMO_BUDDY.id, role: "admin" },
          { tripId: kyoto.id, userId, role: "member" },
        ]);

        // The accepted invitation that "got them into" the Kyoto trip —
        // makes the invitation history look real.
        await tx.insert(tripInvitations).values({
          tripId: kyoto.id,
          invitedBy: DEMO_BUDDY.id,
          invitedUserId: userId,
          status: "accepted",
          respondedAt: new Date(),
        });

        // ------------------------------------------------------------------
        // 2. Tags (per-user) + linking them to the trips
        // ------------------------------------------------------------------
        const insertedTags = await tx
          .insert(tags)
          .values(DEMO_TAG_NAMES.map((name) => ({ userId, name })))
          .onConflictDoNothing() // respects the (userId, name) unique index
          .returning({ id: tags.id, name: tags.name });

        const tagId = (name: string) =>
          insertedTags.find((t) => t.name === name)?.id;

        const tagLinks = [
          { tripId: erbil.id, tag: "city break" },
          { tripId: erbil.id, tag: "food" },
          { tripId: erbil.id, tag: "history" },
          { tripId: kyoto.id, tag: "food" },
          { tripId: kyoto.id, tag: "culture" },
        ]
          .map(({ tripId, tag }) => ({ tripId, tagId: tagId(tag) }))
          .filter((l): l is { tripId: number; tagId: number } => !!l.tagId);

        if (tagLinks.length > 0) {
          await tx.insert(tripsToTags).values(tagLinks);
        }

        // ------------------------------------------------------------------
        // 3. Comments on the Erbil trip (from the demo buddy) + mention
        // ------------------------------------------------------------------
        const [welcomeComment] = await tx
          .insert(comments)
          .values({
            tripId: erbil.id,
            authorId: DEMO_BUDDY.id,
            content:
              "Welcome aboard! 👋 This is what trip comments look like — " +
              "members can discuss plans right here. Try replying!",
          })
          .returning({ id: comments.id });

        await tx.insert(comments).values({
          tripId: erbil.id,
          authorId: DEMO_BUDDY.id,
          content:
            "Tip: watch the sunset over the city from the Citadel walls, " +
            "then tea at Machko Chai Khana and a walk through the Qaysari " +
            "Bazaar 🫖",
        });

        // Mention the new user in the welcome comment
        if (welcomeComment) {
          await tx.insert(mentions).values({
            commentId: welcomeComment.id,
            userId,
          });
        }

        // A planning-stage comment on the Kyoto trip, so the joined trip
        // feels like an active collaboration.
        await tx.insert(comments).values({
          tripId: kyoto.id,
          authorId: DEMO_BUDDY.id,
          content:
            "So glad you joined! ⛩️ I'm thinking spring for the cherry " +
            "blossoms along the Philosopher's Path, what dates work for " +
            "you? Drop your ideas here.",
        });

        // ------------------------------------------------------------------
        // 4. A pending invitation from the demo buddy + its notification,
        //    matching the shapes used in your createTrip controller.
        // ------------------------------------------------------------------
        const [buddyTrip] = await tx
          .insert(trips)
          .values({ ...BUDDY_TRIP, createdBy: DEMO_BUDDY.id })
          .returning({ id: trips.id });

        if (!buddyTrip) throw new Error("Failed to insert buddy trip");

        await tx.insert(tripMembers).values({
          tripId: buddyTrip.id,
          userId: DEMO_BUDDY.id,
          role: "admin",
        });

        const [invite] = await tx
          .insert(tripInvitations)
          .values({
            tripId: buddyTrip.id,
            invitedBy: DEMO_BUDDY.id,
            invitedUserId: userId,
            status: "pending",
          })
          .returning({ id: tripInvitations.id });

        if (invite) {
          await tx.insert(notifications).values({
            recipientId: userId,
            actorId: DEMO_BUDDY.id,
            type: "trip_invite",
            entityType: "trip_invitation",
            entityId: String(invite.id),
            isRead: false,
          });
        }
      });

      console.log(`[seed] Seeded demo data for user ${userId}`);
      return;
    } catch (err) {
      const isLastAttempt = attempt === MAX_ATTEMPTS;
      console.warn(
        `[seed] Demo seeding attempt ${attempt} failed for user ${userId}:`,
        err instanceof Error ? err.message : err,
      );
      if (isLastAttempt) {
        console.error(`[seed] Giving up seeding demo data for user ${userId}`);
        return;
      }
      await new Promise((r) => setTimeout(r, RETRY_DELAY_MS * attempt));
    }
  }
}
