# Software Requirements Specification (`SRS.md`) — `Routefolio.`

**Version:** `0.1 (M0.10 Baseline)` · **Status:** Approved Scope · **Target Budget:** `₹0`

## 1. Product Overview
**Routefolio.** (*"Carving routes, creating memories."*) is an AI-first domestic Indian travel planning and sandbox booking platform built as a responsive English web application (`Next.js + Express Modular Monolith + PostgreSQL/Prisma`). It bridges destination-first and budget-first trip planning with interactive maps, clearly-labelled sandbox hotel/transport discovery, consent-based preferences, revocable trip sharing, and a deterministic payment simulator.

## 2. User Roles & Access Boundaries
- **`guest`:** Browse curated destinations & sandbox discovery, run quota-limited planners, preview interactive maps, hold temporary local/cookie trip draft (48h TTL). Cannot persist cloud trips/preferences or access checkout/admin.
- **`demo_user` (Isolated Demo OTP):** Temporary per-visitor demo session (24h TTL). Isolated completely from real users and strictly blocked (`403`) from `/admin`.
- **`user` (Google OAuth 2.0):** Full access to own trips, saved destinations wishlist (`/saved`), consent-based preferences (`/onboarding`, `/settings/preferences`), revocable share links, and sandbox bookings/payments.
- **`admin`:** Strictly non-demo authenticated admin. Accesses `/admin`, `/admin/inventory` (100+ destinations across Indian states & UTs + sandbox stays/transport), and `/admin/bookings` (read-only bookings, payment transitions, and audit logs). (`/admin/users` deferred to post-MVP.)

## 3. Core Functional Requirements
1. **Curated Destination Catalog (`/destinations`, `/destinations/[slug]`):** 100 curated domestic Indian destinations spanning India's regions, states, and union territories across *Mountains, Beaches, Heritage, Nature, Spiritual,* and *Metros* (structured cleanly to scale to 500+), with indicative Stay + Travel cost estimate bands (`*_paise`), ideal seasons, popular attractions (`curated_spots`), activities, verified coordinates, and properly attributed open-licensed Wikimedia Commons photography.
2. **Dual-Mode Planning (`/plan`):**
   - **Destination-First:** Origin city, destination, dates, travelers -> structured day-by-day **Trip Plan**.
   - **Budget-First:** Origin city, Stay & Travel INR budget, nights, month -> grounded destination recommendations from the 100 curated destinations with explicit **"Why recommended"** explanations.
   - **Budget Honesty Rule:** All budget calculations cover **accommodation and intercity travel only**, explicitly excluding meals, local cabs, and sightseeing tickets.
3. **Trip Plan Studio (`/trips/[tripId]`):** Manual stop editing (add, edit, reorder, delete), conversational AI suggestions requiring **explicit user approval** (`Apply change` / `Keep mine`), interactive **MapLibre + OpenFreeMap** pin visualization (stop order only, never claimed as verified driving routes) + external **Google Maps URL** direction links, and revocable PII-free share links (`/trips/share/[shareToken]`).
4. **Sandbox Discovery (`/discover`):** Curated Indian sandbox Hotels, Flights, Trains, and Buses behind a Provider Adapter interface, persistently badged `Sandbox`.
5. **Authentication & Consent (`/login`, `/onboarding`, `/settings/preferences`):** Google OAuth + collapsed-by-default Demo Account Simulated OTP (`Get demo code`), explicit unchecked-by-default opt-in consent for saved travel preferences, preference wipe, shared-link revocation, and full account data deletion.
6. **Sandbox Booking & Payments (`/bookings/*`):** Server-authoritative integer **paise** pricing, `Idempotency-Key` protection, separate Booking FSM (`DRAFT | HELD | CONFIRMED | CANCELLED | EXPIRED`) and Payment FSM (`INITIATED | PENDING | SUCCEEDED | FAILED | CANCELLED`), zero real financial credential collection.

## 4. Non-Functional & Acceptance Criteria
- **Zero-Cost Compliance:** ₹0 operational spend, no credit cards or billing activation; graceful fallback if free-tier limits hit.
- **Security:** `HttpOnly` first-party cookies via Next.js BFF, CSRF checks, BFF HMAC + timestamp + nonce replay protection, Zod validation, IDOR ownership guards, and zero PII sent to external AI providers.
- **Responsiveness & Accessibility:** Clean layout across `375px`, `768px`, and `1280px+`; WCAG 2.1 AA contrast (`>= 4.5:1` text); `tabular-nums` on all prices/dates/timings.
