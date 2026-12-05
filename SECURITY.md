# Security Architecture & Threat Controls (`SECURITY.md`) — `Routefolio.`

**Version:** `0.1 (M0.10 Baseline)`

## 1. Authentication, Session & Transport Security
- **First-Party Session Cookies:** Next.js BFF stores opaque random session tokens in `HttpOnly; Secure; SameSite=Lax; Path=/` cookies (inaccessible to browser JS against XSS).
- **CSRF Defense:** Mutating BFF routes (`POST`, `PUT`, `PATCH`, `DELETE`) verify double-submit `X-CSRF-Token` matching the session's CSRF secret.
- **BFF <-> Express Integrity & Anti-Replay:** Every BFF call signs `HMAC-SHA256(BFF_SHARED_SECRET, "${timestamp}.${nonce}.${method}.${path}.${bodySha256}")`. Express enforces a **±60s timestamp window** and **single-use nonce** tracking (`NX` TTL in Redis / PG fallback).
- **Open Redirect Prevention:** `/auth/callback` strictly validates `returnTo` against an allowlist of relative internal paths (`/...`), rejecting protocol-relative or external URLs.

## 2. Authorization, RBAC & Isolation
- **RBAC Enforcement:** Express middleware enforces roles (`guest`, `demo_user`, `user`, `admin`).
- **IDOR Prevention:** Every user-owned query scopes explicitly by `userId: req.user.id`.
- **Guest & Demo Isolation + Expiry:**
  - Guest drafts bind to signed anonymous `guestDraftToken` hashes (`48h` expiry); login attaches only unowned matching drafts.
  - Demo OTP challenges generate HMAC-hashed 6-digit codes (`5m` TTL, max 5 attempts, rate-limited) and create ephemeral isolated `DEMO_USER` accounts (`24h` expiry). Demo accounts cannot access real user data or `/admin` (`403`).

## 3. External AI Privacy & Cache Isolation
- **Zero PII to External LLMs:** External AI payloads (Gemini / Groq) accept only whitelisted non-identifying trip parameters (`originCity`, `destinationSlug`, `nights`, `budgetPaise`, `pace`, `stayTier`, `interestTags`). Personal identifiers (names, emails, phones, traveler details, booking refs) are **never** placed in AI prompts; regex PII scrubbing runs solely as defense-in-depth (never relied upon alone as a privacy guarantee).
- **Isolated Personalized Cache:** Personalized AI responses are keyed per `actorType + userId + preference.version` so cached outputs never cross between users or demo visitors.
- **Configurable Quotas:** Both per-user/IP limits and global provider daily/RPM ceilings prevent quota abuse.

## 4. Booking, Payment & Environment Guardrails
- **Strictly Simulated Payments:** Zod schemas reject real card numbers, CVVs, PINs, or live UPI handles.
- **Server-Authoritative Pricing & Atomic Transitions:** All totals compute server-side in integer **paise**. `prisma.$transaction` enforces unique `Idempotency-Key`, unique `PaymentEvent.eventId`, and conditional `HELD -> CONFIRMED` updates so duplicate requests or webhook replays cannot double-confirm.
- **Startup Guard:** Express fails fast on startup if live payment keys or missing `BFF_SHARED_SECRET` / `HMAC_SECRET` are detected.
