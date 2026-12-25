# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Express 5 + TypeScript REST API for a collaborative trip-planning app. PostgreSQL through Drizzle ORM, authentication through Better Auth (email/password + Google), image uploads through UploadThing. ESM (`"type": "module"`), run directly with `tsx` (no build output).

The same app runs in two places, through two entry points that both call `createApp()` from `src/app.ts`:
- `index.ts`: Node server (`createApp()` + `app.listen`). Loads `.env` with dotenv.
- `worker.ts`: Cloudflare Worker (`createApp({ rateLimit: false, requestScopedDb: true })`, bridged with `handleAsNodeRequest` from `cloudflare:node`). Its `fetch` sends `/api/notifications/live` to the live notifications Durable Object and everything else to Express. Configured in `wrangler.jsonc` (`nodejs_compat`); env comes from Worker vars/secrets, or `.dev.vars` locally (see `.dev.vars.example`).

Production topology: the frontend (`https://gesht.vercel.app`, a Vite SPA on Vercel) forwards `/api/*` to this API with Vercel rewrites, so the browser only talks to the frontend's domain. That's why `BETTER_AUTH_URL` and `FRONTEND_URL` are both the frontend URL, and why the Google OAuth redirect URI is `https://gesht.vercel.app/api/auth/callback/google`.

Code under `src/` must run on both: no native modules, and nothing that does I/O or starts timers at module load. The one exception is `src/realtime/cloudflare/`, which imports `cloudflare:*` modules and must only be imported from `worker.ts`.

## Commands

```bash
npm run dev          # tsx watch, loads .env (PORT defaults to 5000)
npm start            # tsx index.ts (dotenv is loaded at the top of index.ts)
npm run build        # tsc — tsconfig has noEmit: true, so this is only a type check

npm run cf:dev       # wrangler dev — Worker locally on :8787, reads .dev.vars
npm run cf:deploy    # wrangler deploy (secrets: npx wrangler secret put <NAME>)
npm run cf:types     # wrangler types — regenerate worker-configuration.d.ts after changing wrangler.jsonc

npm run db:generate  # drizzle-kit generate → new SQL migration in drizzle/
npm run db:migrate   # apply migrations
npm run db:push      # push schema directly (no migration file)
npm run db:studio    # Drizzle Studio
npm run db:clean-trip-notifications [-- --dry-run]  # delete old notifications about deleted/left trips
```

There is no test suite and no linter configured.

Env vars used: `DATABASE_URL`, `FRONTEND_URL` (CORS origin + Better Auth trusted origin + allowed WebSocket origin), `BETTER_AUTH_URL`, `LIVE_NOTIFICATIONS_URL` (the Worker's own `wss://…/api/notifications/live`; unset = live notifications off), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `PORT`, `NODE_ENV`. Better Auth and UploadThing also read their own secrets from the environment (e.g. `BETTER_AUTH_SECRET`, `UPLOADTHING_TOKEN`).

Note: `src/lib/index.ts` uses the Neon serverless driver (`drizzle-orm/neon-serverless` + `@neondatabase/serverless` Pool, which talks over WebSockets). The Postgres in `docker-compose.yml` is plain Postgres, so pointing `DATABASE_URL` at it will not work with this driver without changes.

## Architecture

**Request pipeline (`src/app.ts`)** — order matters:
1. `helmet`, rate limit on `/api` (500 req / 15 min, in memory, Node only), CORS with credentials, then `requestScopedDb` (Workers only).
2. `/api/auth/*splat` → Better Auth handler. This is mounted **before** `express.json()` on purpose; Better Auth must read the raw body.
3. `express.json({ limit: "10kb" })`, then `/api/uploadthing` (UploadThing does its own session check in `src/lib/uploadthing.ts`).
4. Feature routers, each mounted with `authMiddleware`. Several routers share the `/api` prefix, and `tripsRouter` is mounted last. Because `authMiddleware` is attached per mount, a request that falls through several `/api` mounts runs the session check more than once (Better Auth's 5-minute cookie cache softens this).
5. `errorHandler` (handles `err.isOperational` and Postgres unique violation `23505`).

**Auth** — `src/utils/auth.ts` configures Better Auth with the Drizzle adapter, `bearer()` and `username()` plugins, and extra user fields `bio` / `location`. `authMiddleware` calls `auth.api.getSession` and sets `req.userId` and `req.session`; controllers type `req` as `AuthenticatedRequest`. The Better Auth tables (`user`, `session`, `account`, `verification`) are hand-written in `src/db/schema/user.ts`, so changes to Better Auth plugins/fields must be mirrored there and migrated.

Every user needs a `username`: profiles and user search look users up by it. Email sign-up sends one. For sign-ups without one (Google), `databaseHooks.user.create.before` generates one from the display name (`src/utils/generateUsername.ts`; the email is never used, so it isn't exposed). Rows inserted directly into `user` skip Better Auth hooks and must set `username` themselves (see the demo user in `src/seed/seedDemoTrips.ts`). `npm run db:backfill-usernames [-- --dry-run]` fills in existing rows that have none.

**Database connection** (`src/lib/index.ts`) — `db` is a Proxy. Inside a request that went through `requestScopedDb` (the Worker), it points to that request's own Neon Pool, which is closed when the response ends. Otherwise it points to one shared Pool, created on first use (Node). This is needed because Neon WebSocket connections can't be reused across requests on Workers. Always import `db` from `src/lib/index.ts`, never create a `Pool` at module scope, and don't use `db` after the response has been sent. Interactive `db.transaction()` is used throughout, which is why the `neon-http` driver can't be used.

**Layers** — `routes/` only map paths to handlers (and optional `validate(zodSchema)` middleware from `middleware/validate.ts`); all logic and DB access lives in `controllers/`. There is no service layer. Controllers use `db` from `src/lib/index.ts` (relational queries via `db.query.*` and the query builder), and return through `successResponse` / `errorResponse` in `utils/responses.ts`. Response shapes are not uniform: success is `{ success, message, data }`, `errorResponse` is `{ success: false, error }`, `validate` returns `{ success: false, errors }`, and `errorHandler` returns `{ success: false, message }`.

**Schema** — one file per table in `src/db/schema/`, all re-exported from `src/db/schema/index.ts` (this is also what `drizzle.config.ts` reads). New tables and their `relations()` must be exported there to appear on `db.query`.

**Domain rules worth knowing before editing trips:**
- **Trip status is derived, not stored.** `trips` has no status column (the `trip_status` pgEnum exists but is unused by the table). Controllers compute it with `utils/calculateTripStatus.ts` from `startDate`, `endDate`, `cancelledAt`.
- **Map pin:** a trip has at most one, in `trips.destinationLat` / `destinationLng` (numbers, in degrees). They are always both set or both null; `TripSchema` and `TripPinSchema` reject anything else. `PATCH /trips/:id` with `null` for both removes the pin.
- **Cover photo:** not stored. `GET /trips`, `GET /trips/:id` and `GET /trips/diary` return `coverImage`, the URL of the first photo added to the trip, or null. All three must pick the same photo.
- **Trip count on profiles:** `tripCount` in `GET /users/:username/profile` is the number of trips in that person's diary, not the trips they created or joined.
- **Permissions:** a user can manage a trip if they are `trips.createdBy` or have `trip_members.role === "admin"`. Creating a trip also inserts the creator as an `admin` member. These checks are inlined in each controller.
- **Roles in a trip** (Driver, Cooking…) are rows in `trip_member_responsibilities`, each with a note of up to 500 characters. They aren't `trip_members.role`. The creator and admins hand them out; whoever has a role can also change its note. The rows belong to the user and the trip, not to the membership, so anything that takes someone out of a trip must call `deleteTripRolesFor` (`removeTripMember` and `leaveTrip` do).
- **Clearing things:** `PATCH /trips/:id` with `""` as `startDate` or `endDate` clears that date, and `PUT /trips/:tripId/tags` with an empty list removes all tags.
- **Three ways a trip leaves a user's list** (all filtered out in `getTrips`): soft delete via `trips.deletedAt` (creator only, also removes members/invites/notifications), per-user hide via `removed_trips`, and per-user archive into `trips_diary`. Adding to the diary clears a `removed_trips` row; deleting a diary entry inserts one.
- **Notifications are polymorphic** (`type`, `entityType`, `entityId` as text, no FK to the entity). They are inserted inline inside the same `db.transaction` as the action that triggers them (invites, follows, member removal, etc.), and must be deleted manually when the entity goes away (see `deleteTrip`). When someone stops being part of a trip (`removeTripMember`, `leaveTrip`), `deleteTripNotificationsFor` deletes *their* notifications about it (entity `trip`, and their `trip_invitation`); a removed member then gets only the new `trip_member_removed` one.

**Live notifications and comments** (`src/realtime/`) — pushes new notifications and trip comment changes to online users over WebSockets. Postgres stays the source of truth; this only sends a copy.
- One `NotificationHub` Durable Object per user (`getByName(userId)`, binding `NOTIFICATION_HUB`). It holds that user's sockets with the Hibernation API, answers `"ping"` with `"pong"` without waking up, and stores nothing.
- Connecting: the client calls `POST /api/notifications/live-ticket` (cookie auth, through Vercel) and gets `{ url, ticket, expiresAt }`, then opens `url?ticket=…` directly on the Worker's domain (the cookie isn't sent there, and Vercel rewrites aren't known to forward WebSockets). Tickets are HMAC-signed with `BETTER_AUTH_SECRET` and last 60s (`liveTicket.ts`). The Worker also checks `Origin === FRONTEND_URL`.
- Sending: any code that inserts notifications must add `.returning({ id: notifications.id })` and call `publishNotifications(rows)` from `liveNotifications.ts` **after** the transaction commits and **before** responding (it reads `db` to shape the rows like `GET /notifications`). It never throws. Messages are `{ type: "notification.created", data }`.
- Comments use the same sockets: `commentsController` calls `publishCommentSaved` / `publishCommentDeleted` from `liveComments.ts` (same rules: after the write, before responding, never throws), which sends to the hub of every current trip member. Messages are `comment.created` / `comment.updated` (data = an item of `GET /trips/:tripId/comments`) and `comment.deleted` (`{ id, tripId }`). Any other code that changes comments must call them too.
- The publisher itself is set through `livePublisher.ts`. On Node none is set, so nothing is sent and `url` is null. Use `npm run cf:dev` to try live updates locally.
- Not live yet: deleted or read notifications (clients see those on their next fetch), and seed notifications and comments.
- Any change to Durable Object classes needs a new entry in `migrations` in `wrangler.jsonc`; never edit an entry that has been deployed.

**Pagination** — `utils/cursorPagination.ts` provides opaque base64url cursors (`parsePaginationParams`, `decodeCursor`, `buildCursorPage`); fetch `limit + 1` rows to detect the next page. Notifications use it.

**Demo seed** — `src/seed/seedDemoTrips.ts` runs from Better Auth's `databaseHooks.session.create.after`, i.e. on every sign-in. It is idempotent (skips if the demo user `demo-buddy-aria` has already invited this user) and creates sample trips, tags, comments, an invite and notifications. Errors are logged and swallowed so sign-in still succeeds.

**Not wired to routes:** `controllers/mentionsController.ts`, `getTripImages`, and `updateDiaryEntry` exist but no router uses them.

## Conventions

- Imports use explicit extensions, and the code mixes `.js` and `.ts` (`allowImportingTsExtensions` is on). Both resolve under `tsx`; keep an extension on every relative import.
- `verbatimModuleSyntax` is on: type-only imports must use `import type`.
- `noUncheckedIndexedAccess` is on: `rows[0]` is `T | undefined`, so check before use.
- In `routes/trips.ts`, static paths (e.g. `/trips/diary`) must be declared before dynamic ones (`/trips/:id`).
- Migrations in `drizzle/` are generated by drizzle-kit; don't hand-edit them or the `meta/` snapshots.
