# REST API Specification (`API.md`) — `Routefolio.`

**Version:** `0.1 (M0.10 Baseline)` · **Pattern:** Browser -> Next.js BFF (`/api/bff/*`) -> Express (`/api/v1/*`)

## 1. Transport, Security & Envelope Conventions
- **Cookies & CSRF:** Browser sends first-party `HttpOnly; Secure; SameSite=Lax` cookie (`rf_session`) + `X-CSRF-Token` header on all `POST/PUT/PATCH/DELETE` calls to `/api/bff/*`.
- **BFF <-> Express Integrity & Anti-Replay:** BFF forwards session context with `X-BFF-Timestamp`, `X-BFF-Nonce`, `X-BFF-Body-SHA256`, and `X-BFF-Signature` (HMAC-SHA256). Express rejects stale (>60s) or replayed nonces.
- **Validation:** Every request body, query, and path param is validated with **Zod**.
- **Standard Error Envelope:**
  ```json
  { "error": { "code": "VALIDATION_ERROR", "message": "Human-readable message", "requestId": "uuid" } }
  ```

## 2. Endpoint Contracts (By Domain Module)

| Module | Endpoint | Access | Request / Key Rules |
| :--- | :--- | :--- | :--- |
| **System** | `GET /api/v1/health` | Public | Returns service, Neon DB, and Redis/fallback status |
| **Auth** | `GET /api/v1/auth/google/url` · `POST /api/v1/auth/google/callback` | Public | PKCE/state verified; returns opaque session + merges matching `guestDraftToken` |
| **Auth** | `POST /api/v1/auth/demo-otp/request` · `POST /api/v1/auth/demo-otp/verify` | Public | Demo accounts only; rate-limited; issues isolated `DEMO_USER` session (24h TTL) |
| **Auth** | `POST /api/v1/auth/guest/session` · `GET/POST /api/v1/auth/guest/drafts` | Guest | Signed `rf_guest_draft` token (48h TTL); drafts atomically claimed on sign-in |
| **Auth** | `GET /api/v1/auth/me` · `POST /api/v1/auth/session/rotate` · `POST /api/v1/auth/logout` · `DELETE /api/v1/auth/account` | Authenticated | Session lookup, atomic token rotation, token revocation, cascade account & data deletion |
| **Preferences** | `GET /api/v1/preferences` · `PUT /api/v1/preferences` · `DELETE /api/v1/preferences` | `user`, `demo_user` | Requires `optInConsent: true` to store preferences; `DELETE` wipes & increments version |
| **Destinations** | `GET /api/v1/destinations` · `GET /api/v1/destinations/:slug` | Public | Filters by `q`, `region`, `category`, `month`, `maxBudgetPaise`, `featuredOnly`, `sort`, `page`, `pageSize`; detail returns `curatedSpots`, sample sandbox stays/transports (airport metadata enriched via OurAirports `CC0`), static `realHotelReferences` (OSM `ODbL`, zero prices/availability), and `relatedDestinations` |
| **Saved** | `GET /api/v1/saved` · `POST/DELETE /api/v1/saved/:destinationId` | `user`, `demo_user`, `admin` | Implemented inside `destinations` module; validates UUID `destinationId`, isolates non-showcase actors, idempotent save/unsave synced across cards, detail pages & `/saved` |
| **Planner / AI** | `GET /api/v1/planner/status` · `POST /api/v1/planner/budget-match` · `POST /api/v1/planner/generate` · `POST /api/v1/planner/copilot` | Public (Quota) | Grounds destination matches, day-by-day plans & Copilot refinement patches (`operation: "copilot_suggest"`) on PostgreSQL catalog, curated spots, weather summaries, routing constraints & integer-paise sandbox inventory; cascades across configured free providers (`Gemini -> Groq -> OpenRouter -> Deterministic fallback`) with zero PII, per-actor/global quotas, actor-isolated caching, and explicit user approval (`applied: false`, `requiresUserApproval: true`) |
| **Trips** | `GET/POST /api/v1/trips` · `GET/PATCH/DELETE /api/v1/trips/:tripId` | `user`, `demo_user`, `admin` (Owner Only) | Enforces `scopeOwnedTripWhere` isolation; server recalculates Stay + Intercity Transit totals in paise; supports `title` rename, origin/traveler edits & manual day/stop editing (`add/edit/reorder/delete`) |
| **AI Copilot** | `POST /api/v1/trips/:tripId/ai-suggest` · `POST /apply-suggestion` | `user`, `demo_user`, `admin` (Owner Only) | `ai-suggest` stores `pendingAiPatch`; `apply-suggestion` commits (`approve: true`) or clears (`approve: false`) transactionally |
| **Share** | `POST/DELETE /api/v1/trips/:tripId/share` · `GET /api/v1/shared/:token` | Owner / Public | Revocable privacy-safe snapshot (excludes user identity, emails, departure origin city & booking fields) |
| **Discovery** | `GET /api/v1/discovery/hotels` · `/hotels/:id` · `/transport` · `/transport/:id` · `POST /quote` · `GET /weather` · `POST /route-geometry` | Public (Rate-limited) | Queries `SandboxDiscoveryProviderAdapter` over 300 hotels & 818 audited transport routes (OurAirports `CC0` IATA enrichment, `isSandbox: true`) + real `realHotelReferences` (OSM `ODbL`), cached **Open-Meteo** live forecasts (`2h` TTL, 16d window), and cached **OSRM** mainland driving geometry (`24h` TTL, `1.1s` throttle, island/ferry safe fallback) |
| **Bookings** | `POST /api/v1/bookings` · `GET /api/v1/bookings` · `GET /:id` · `POST /:id/cancel` | Owner Only | `POST /bookings` requires `Idempotency-Key`; calculates all paise totals server-side |
| **Payments** | `POST /api/v1/payments/orders` · `POST /api/v1/payments/simulate` | Owner Only | Rejects real financial credentials; triggers atomic `HELD -> CONFIRMED` flow |
| **Admin** | `GET /api/v1/admin/ping` · `GET /summary` · `CRUD /inventory` · `GET /bookings` · `GET /audit-logs` | `admin` Only | Strictly rejects `guest`, `user`, and `demo_user` (`403`) |
