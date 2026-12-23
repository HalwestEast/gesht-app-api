# Frontend plan: better "Find people" search (+ optional username editing)

You are working in the **Gesht frontend** (React + Vite SPA, deployed on Vercel at `https://gesht.vercel.app`). The backend (Express API, running as a Cloudflare Worker) has a new user-search endpoint. Your job is to switch the "Find people" page to it. Part 2 is optional and lets users change their username.

## Background

- The browser never calls the API host directly. `vercel.json` rewrites `/api/*` to the API, so always use **relative** `/api/...` URLs through the existing API helper (it sends `credentials: "include"`). Don't add the `workers.dev` URL anywhere.
- Every user has a `username` (lowercase, `a-z 0-9 _ .`, 3–30 chars). Email sign-up asks for one. Google sign-up now gets one generated from the display name (e.g. `hemin_ali`).
- Never display other users' emails.

## What exists today (seen in the production bundle; find the real files by searching for these strings)

- **Find people page:** the route chunk is named `search`. It renders the heading "Find people", the text "Search by username to follow someone", and an input with placeholder `Search by username...` plus a "Find" button.
- **Lookup hook:** a `useMutation` that calls `` `/api/users/find?username=${encodeURIComponent(username)}` `` and reads `response.data.data`. It returns **one** user and needs the **exact** username: no partial matches, no name search, and `@name` fails.
- **Result card:** Avatar (`image`, falls back to the first letter of `name`), `name`, `@username`, and a Follow/Unfollow button component. The Follow/Unfollow mutations take the user id as their variable:
  - `POST /api/users/follow` with body `{ followUserId }`
  - `DELETE /api/users/unfollow` with body `{ unfollowUserId }`
- **Profile:** a `useQuery` with key `["users", "profile", username]` that calls `` `/api/users/${username}/profile` ``. Find the route that renders it; search results should link there.
- **Toasts:** `sonner`. **Data fetching:** TanStack Query. **Routing:** TanStack Router. **UI:** shadcn/ui-style components (`Item`, `Avatar`, `Button`, `Input`).
- **Auth:** the Better Auth client (`createAuthClient`) with the username client plugin, and `baseURL: "https://gesht.vercel.app"`.

## New API: `GET /api/users/search`

Query params:
- `q` (required): any text. The server trims it, drops a leading `@`, squeezes spaces and lowercases it. It matches **partially** and **case-insensitively** against username, display username and name. Every word must match, so `ali hemin` finds "Hêmin Ali".
- `limit` (optional): default `20`, max `50`.

Results are ranked: exact username first, then usernames that start with the text, then names that start with it, then the rest. The logged-in user and users without a username are never returned.

Response 200 (note: `data` holds the object directly, **not** `data.data` like `/find`):
```json
{
  "success": true,
  "message": "Success",
  "data": {
    "users": [
      {
        "id": "opJW…",
        "name": "Hêmin Ali",
        "username": "hemin_ali",
        "displayUsername": "hemin_ali",
        "image": "https://…",
        "isFollowing": false
      }
    ],
    "hasMore": false
  }
}
```
`image` can be `null`. `hasMore: true` means more than `limit` people matched.

Errors: `400 { success: false, error: "Search text is required" }` when `q` is missing or blank; `401` when not logged in; `500 { success: false, error: "Failed to search users" }`. If `q` is only `"@"`, the response is 200 with `users: []`.

`/api/users/find` still works, but stop using it.

## Part 1 — Search as you type on the Find people page (required)

1. **Types:** add `UserSearchResult` and `UserSearchResponse` matching the JSON above, next to the existing user types.
2. **Hook `useUserSearch(text)`:**
   - Normalize like the server: `text.trim().replace(/^@+/, "")`.
   - Debounce by ~300 ms. Use the project's debounce hook if there is one, otherwise add a small `useDebouncedValue`.
   - Use `useQuery` with key `["users", "search", normalized.toLowerCase()]`, and `enabled` only when the normalized text is non-empty.
   - `queryFn` calls `` `/api/users/search?q=${encodeURIComponent(normalized)}&limit=20` `` through the existing API helper and returns `response.data`. Pass the query's `signal` if the helper supports it, so old requests get cancelled.
   - Set `placeholderData: keepPreviousData` (results don't flash while typing) and `staleTime: 30_000`.
3. **Page UI** (replace the mutation-based single result):
   - Copy: subtitle "Search by name or username". Input placeholder `Search by name or @username`, with an `aria-label`. Remove the "Find" button; searching happens as you type.
   - Empty input: a short hint, no request.
   - First load: 3 skeleton rows. Later loads: a small spinner in or next to the input; keep showing the previous results.
   - Results: a list (`role="list"`) of the existing card style: avatar, name (add `dir="auto"` so Arabic/Kurdish names render correctly), `@username` and the existing Follow/Unfollow button. Clicking the card, but not the button, navigates to that user's profile route.
   - No results: `No people match "<text>"`.
   - `hasMore`: muted text, "Showing the first 20 matches. Type more to narrow it down."
   - Error: reuse the existing red error box style with the server message.
4. **Follow / Unfollow from the results:** on success, update the cached search results instead of refetching:
   ```ts
   queryClient.setQueriesData<UserSearchResponse>({ queryKey: ["users", "search"] }, (old) =>
     old && { ...old, users: old.users.map((u) => (u.id === userId ? { ...u, isFollowing } : u)) });
   ```
   Also invalidate `["users", "profile"]`. Keep the existing per-button loading state ("Following…" / "Unfollowing…").
5. **Clean up:** delete the `/api/users/find` mutation hook if nothing else uses it.

## Part 2 — Let users change their username (optional, recommended)

Google users got a generated username they didn't choose. Add a username field wherever the user edits their profile (look for the form that edits `name`/`bio`/`location`):
- Prefill it with the session user's `username`. Normalize the input: trim, drop a leading `@`, lowercase.
- Client-side rule (same as the server): `/^[a-z0-9_.]{3,30}$/`.
- Availability check, debounced: `authClient.isUsernameAvailable({ username })` returns `{ available: boolean }`. It reports your **own** current username as taken, so skip the check when the value equals the current username.
- Save with `authClient.updateUser({ username })`. Map these error codes to friendly messages: `USERNAME_IS_ALREADY_TAKEN`, `USERNAME_TOO_SHORT`, `USERNAME_TOO_LONG`, `INVALID_USERNAME`.
- After a successful save: refresh the session, invalidate `["users", "profile"]` and `["users", "search"]`. If the user is on their own profile page under the old username, navigate to the new one.
- Apply the same client-side rule to the **email sign-up** form's username field, so both paths accept the same usernames.

## Acceptance checklist

- [ ] Typing `haw`, `HAWA`, `@hawa`, or part of a person's name shows matching people within ~0.5 s of the last keystroke.
- [ ] A two-word name typed in either order (`ali hemin` / `hemin ali`) finds the person.
- [ ] Typing `_` or `%` doesn't list everyone.
- [ ] You never appear in your own search results.
- [ ] Follow/Unfollow in the results updates the button straight away, and the profile page shows the same state.
- [ ] Clicking a result opens that person's profile.
- [ ] No emails are shown anywhere on the page.
- [ ] Works on a phone-width screen, and Arabic/Kurdish names display right-to-left correctly.
- [ ] (Part 2) A Google user can change their username; taken or invalid names show a clear message; the profile URL uses the new name afterwards.
- [ ] The production build and type check pass.

## Rollout

The API change is backward compatible, so deploy order doesn't break anything. The new page needs the API with `/api/users/search` deployed first. Test it on a Vercel preview deployment before merging.
