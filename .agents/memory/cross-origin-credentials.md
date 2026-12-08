---
name: Cross-origin credentials on Render
description: Generated API client hooks must send credentials: "include" so somiren.com -> api.somiren.com requests carry the session cookie
---

In production on Render, the frontend (`somiren.com`) calls the API on a different origin (`api.somiren.com`), whereas in Replit dev both share the same origin. Any `fetch` call (including `@workspace/api-client-react`'s `customFetch`) that omits `credentials: "include"` works in dev but immediately fails with HTTP 401 in production.

**Why:** Browser `fetch` defaults to `credentials: "same-origin"`, which silently drops `HttpOnly` session cookies on cross-origin requests.
**How to apply:** Keep `credentials: "include"` as the default in `lib/api-client-react/src/custom-fetch.ts` and prefer `useAdminApi()` / `apiFetch()` helpers for authenticated requests.
