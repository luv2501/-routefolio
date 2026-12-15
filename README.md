# Routefolio. — *Carving routes, creating memories.*

An **AI-first domestic Indian travel planning and preview booking platform** built as a decoupled **Next.js App Router + Signed BFF Proxy** frontend and an **Express 5 + Prisma + TypeScript Modular Monolith** backend at a strict **₹0 operational cost**.

Routefolio pairs live **Gemini (`gemini-3.5-flash-lite`)** trip orchestration, deterministic Indian budget estimation (**integer paise arithmetic**), interactive **MapLibre GL JS + OpenFreeMap** vector maps, cached **Open-Meteo** weather and **OSRM** road geometry, and ACID-transactional **booking holds & simulated payment state machines** across **100 curated Indian destinations**, **308 attractions**, **300 stays**, and **818 geographically audited transport routes**.

---

## Core Engineering Highlights

- **Exact Integer-Paise Financial Math (`*_paise`):** Every hotel rate, intercity fare, GST calculation (`12%` stay + `5%` transit), line item, and payment total uses PostgreSQL `INTEGER` paise (`100 paise = ₹1`) enforced by database `CHECK` constraints (`total_paise = stay_subtotal_paise + transport_subtotal_paise + simulated_tax_paise`, `line_total_paise = quantity * unit_price_paise`), preventing IEEE-754 floating-point drift.
- **Actor-Scoped `Idempotency-Key` Deduplication:** `POST /api/v1/bookings` scopes idempotency hashes per actor (`${userId}:${sha256(key)}`), eliminating cross-user collisions while safely replaying duplicate checkout clicks (`200 OK`, `replayed: true`) inside atomic `prisma.$transaction` blocks and lazily expiring stale 15-minute `HELD` bookings (`HELD -> EXPIRED`).
- **Decoupled Booking & Payment State Machines:** Booking states (`DRAFT`, `HELD`, `CONFIRMED`, `CANCELLED`, `EXPIRED`) remain strictly decoupled from payment order states (`INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `CANCELLED`) in `payment_orders` + append-only `payment_events` + `audit_logs`. Failed payment attempts keep active holds retryable until expiry, and cancelling a `CONFIRMED` booking records a deterministic simulated refund event and audit entry.
- **Zero-PII AI Orchestration (`aiPrivacy.ts`) & Attraction Matching (`attractionMatcher.ts`):** Context passed to `ChainedAiPlannerProvider` (`Gemini -> Groq -> OpenRouter -> Deterministic Indian Planner`) strips emails, phone numbers, PAN strings, and card-length digit sequences (`containsPiiSignals`) while grounding proposals in PostgreSQL inventory, 16-day Open-Meteo weather forecasts, and mainland OSRM routing constraints. Shared post-provider validation prevents duplicate stops, enforces single-day scope isolation, marks unverified non-catalog stops (`isUnverified: true`, `lat: null`, `lng: null`), avoids generic-noun cross-matches (`Monastery`, `Temple`, `Lake`, `Fort`, `Falls`), and requires explicit user approval (`applied: false`, `requiresUserApproval: true`) before persisting.
- **Zero-Trust BFF Proxy & RBAC:** First-party `HttpOnly; SameSite=Lax` opaque session cookies + HMAC-signed double-submit CSRF tokens (`X-CSRF-Token`) authenticate browser traffic to `/api/bff/*`, which forwards signed HMAC-SHA256 requests (`X-BFF-Timestamp`, `X-BFF-Nonce`, `X-BFF-Body-SHA256`, `X-BFF-Signature`) with ±60s freshness and single-use anti-replay nonces (`Upstash Redis` with automatic Neon PostgreSQL fallback) to Express. Administrator routes enforce `[requireAuth, requireNonDemo, requireRole("ADMIN")]` and write immutable audit logs.

---

## System Architecture

```mermaid
flowchart LR
  Browser["Browser Client (Next.js App Router, MapLibre GL JS)"]
  BFF["Next.js 16 BFF Proxy (/api/bff/*, HttpOnly Cookies + CSRF)"]
  Express["Express 5 Modular Monolith (/api/v1/*, Zod + HMAC/Nonce Guard)"]
  PG["Neon PostgreSQL (Prisma 7, 21 Tables, Integer Paise)"]
  Redis["Upstash Redis Free (Nonces, RL, Fallback to PG)"]
  AI["Chained AI Engine (Gemini 3.5 Flash-Lite -> Groq -> OpenRouter -> Deterministic)"]
  OpenData["Open Data Adapters (Open-Meteo Weather, OSRM Roads, OpenFreeMap)"]

  Browser -->|"HTTPS + X-CSRF-Token"| BFF
  BFF -->|"Signed HMAC + Nonce + X-Session-Token"| Express
  Express -->|"ACID Transactions ($transaction)"| PG
  Express -->|"Quotas, Rate Limits & Nonces"| Redis
  Express -->|"Zero-PII Whitelisted JSON"| AI
  Express -->|"2h Weather / 24h Route Cache"| OpenData
  Browser -->|"Lazy Vector Tiles"| OpenData
```

### Modular Monolith Layout (`backend/src/modules/`)

| Module | Responsibility |
| :--- | :--- |
| **`auth`** | Google OAuth 2.0 PKCE + OIDC (`jose`), isolated per-visitor Demo OTP (`24h`), `48h` Guest drafts + atomic merge, session rotation, account deletion |
| **`preferences`** | Consent-gated personalization (`optInConsent`, `version`) with actor-isolated AI cache invalidation |
| **`destinations`** | 100 Indian destinations, 308 curated spots, wishlist sync (`/api/v1/saved`), `OurAirports` IATA & `OpenStreetMap` (`ODbL`) references |
| **`planner`** | Destination-First & Budget-First plan generation, multi-provider AI fallback chain, `attractionMatcher.ts`, approval-gated Copilot diffs |
| **`trips`** | Owner-scoped CRUD (`/api/v1/trips`), `selectedHotelId` / `selectedTransportId` persistence, transactional AI patch apply, revocable PII-free share links |
| **`discovery`** | Adapter over 300 hotels & 818 audited flight/train/bus corridors, `Open-Meteo` (`2h` TTL) weather, `OSRM` (`24h` TTL) mainland driving geometry |
| **`bookings`** | Atomic 15-minute `HELD` holds, server-side integer-paise recalculation, actor-scoped `Idempotency-Key`, lazy expiration, cancellation & simulated refunds |
| **`payments`** | HMAC-signed `payment_orders`, append-only `payment_events`, deterministic `SUCCEEDED` / `FAILED` / `CANCELLED` simulator, atomic `HELD -> CONFIRMED` promotion |
| **`admin`** | RBAC-only overview metrics, platform bookings search & cancellation, hotel/transport active toggle & paise rate editor, immutable `audit_logs` feed |

---

## Product Preview

### 1. Editorial Landing & Dual-Mode Trip Entry
Split editorial hero in Deccan Forest palette with destination-first and budget-first trip entry points.

![Routefolio Landing Page](./docs/screenshots/01-landing.png)

### 2. Curated Indian Destinations Directory (`/destinations`)
Filterable catalog across 100 Indian destinations (36 States & Union Territories) with wishlist sync and transparent 3-night cost guides.

![Curated Indian Destinations](./docs/screenshots/02-destinations.png)

### 3. AI Trip Studio, Interactive Map & Smart Suggestions (`/plan`)
Day-by-day Udaipur plan paired with live weather outlook, context-aware Copilot suggestion chips, and approval-gated refinements synced with MapLibre route pins.

![AI Trip Studio and Smart Suggestions](./docs/screenshots/03-ai-planner-map.png)

### 4. Stays & Intercity Transport Discovery (`/discover`)
Adapter-backed filtering across 300 stays and 818 geographically audited flight, train, and bus corridors with comparison drawers and live estimates.

![Stays and Transport Discovery](./docs/screenshots/04-stays-transport.png)

### 5. Preview Checkout & 15-Minute Hold (`/bookings/checkout`)
Server-recalculated integer-paise breakdown (stay, round-trip transit, simulated GST) with idempotent `HELD` reservation creation.

![Preview Checkout and Hold Summary](./docs/screenshots/05-simulated-checkout.png)

### 6. Confirmed Reservation Receipt (`/bookings/[bookingId]`)
Confirmed booking receipt (`RF-*`) displaying itemized quantities, payment order summary (`PAY-*`, `SUCCEEDED`), and one-click cancellation with simulated refund tracking.

![Confirmed Booking Receipt](./docs/screenshots/06-bookings-receipt.png)

### 7. RBAC Admin Operations & Audit Trail (`/admin`)
`ADMIN`-only portal displaying platform KPIs, booking lifecycle counts, succeeded payment volume, sandbox inventory toggles, and immutable `audit_logs`.

![Admin Portal Overview and Audit Logs](./docs/screenshots/07-admin-portal.png)

---

## Tech Stack (Verified ₹0)

- **Frontend:** Next.js `16.5.0` (App Router, Turbopack), React `19.3.1`, TypeScript (`strict`), Tailwind CSS v4, Radix UI, Lucide Icons, MapLibre GL JS `6.21.0`
- **Backend:** Node.js `24+`, Express `5.3.0`, TypeScript, Prisma `7.10.1` (`@prisma/adapter-pg`), Zod `4.6.7`, Helmet, CORS, `jose`
- **Database & Cache:** Neon PostgreSQL Free + Upstash Redis Free *(automatic PostgreSQL fallback when Redis is unset)*
- **AI & Open Data:** Gemini Developer API Free (`gemini-3.5-flash-lite`) -> Groq (`openai/gpt-oss-20b`) -> OpenRouter (`openrouter/free`) -> Deterministic Catalog Planner; `OpenFreeMap` tiles, `Open-Meteo` forecasts, `OSRM` routing, `OurAirports` (`CC0`), `OpenStreetMap` (`ODbL`)

---

## Local Development Setup

### Prerequisites
- Node.js `>= 20` (tested on `v24.19.0`) & npm
- A Neon (or local) PostgreSQL database URL

### 1. Install Dependencies
```bash
git clone https://github.com/luv2501/routefolio.git
cd routefolio

cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure Environment Variables

Copy `backend/.env.example` to `backend/.env` and configure `frontend/.env.local`. Never commit `.env` files.

**Backend (`backend/.env`):**

| Variable | Purpose | Required |
| :--- | :--- | :---: |
| `DATABASE_URL` | Pooled PostgreSQL URL (`sslmode=verify-full`) | Yes |
| `DIRECT_URL` | Direct PostgreSQL URL for Prisma migrations | Yes |
| `BFF_SHARED_SECRET` | Random secret (`>= 32` chars) shared with Next.js BFF | Yes |
| `CORS_ORIGIN` | Explicit allowed origin (e.g. `http://localhost:3000`) | Yes |
| `GEMINI_API_KEY` | Google AI Studio key (`gemini-3.5-flash-lite`) | Optional *(falls back offline)* |
| `GROQ_API_KEY` / `OPENROUTER_API_KEY` | Optional Tier-2/Tier-3 free AI fallback keys | Optional |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth 2.0 client (Demo OTP works without it) | Optional |
| `ADMIN_EMAILS` | Comma-separated verified Google emails granted `ADMIN` | Optional |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | Redis nonces & rate limits (falls back to PostgreSQL) | Optional |

**Frontend (`frontend/.env.local`):**

| Variable | Purpose | Required |
| :--- | :--- | :---: |
| `BACKEND_INTERNAL_URL` | Express API base URL (`http://localhost:4000`) | Yes |
| `BFF_SHARED_SECRET` | Must match `backend/.env` (`>= 32` chars) | Yes |
| `NEXT_PUBLIC_SITE_URL` | Public site origin (`http://localhost:3000`) | Yes |

### 3. Migrate & Seed Database
```bash
cd backend
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
```

### 4. Run Locally
```bash
# Terminal 1 — Backend API (http://localhost:4000)
cd backend && npm run dev

# Terminal 2 — Frontend & BFF Proxy (http://localhost:3000)
cd frontend && npm run dev
```

---

## Automated Verification & Test Suite

- **Backend (`backend/`):**
  - `npm run lint` (`eslint .`) & `npm run typecheck` (`tsc -p tsconfig.typecheck.json --noEmit`) & `npm run build` (`prisma generate && tsc`)
  - `npx tsx --test tests/*.test.ts` — **45/45 tests passing** across **11 test files**:
    - `admin.test.ts` — `403` RBAC rejection for `USER`/`DEMO_USER`, `200` `ADMIN` access, inventory toggles/rates, audit log persistence
    - `bookings.test.ts` — Server-side integer-paise calculation (tampered client totals stripped), combined stays + transport holds, actor-scoped `Idempotency-Key`, lazy `HELD -> EXPIRED`, ownership isolation
    - `payments.test.ts` — Payment order creation/reuse, `FAILED -> SUCCEEDED` retry promotion to `CONFIRMED`, expiry/duplicate rejection, cancellation refund & audit logs, financial credential blocking
    - `planner.test.ts` — Zero-PII scrubbing, mocked Gemini/OpenRouter failover, quota fallback, actor-isolated caching, generic-noun attraction ambiguity & day-scope validation
    - `discovery.test.ts`, `destinations.test.ts`, `trips.test.ts`, `catalog-and-schema.test.ts`, `oauth-and-rbac.test.ts`, `security-and-auth.test.ts`, `env-and-health.test.ts`
- **Frontend (`frontend/`):**
  - `npm run lint` (`eslint`), `npm run typecheck` (`next typegen && tsc --noEmit`), and `npm run build` (`next build`, Turbopack compiling all **40** App Router & BFF endpoints cleanly)

---

## Documentation Index

- [TASKS.md](./TASKS.md) · [ARCHITECTURE.md](./ARCHITECTURE.md) · [DATABASE.md](./DATABASE.md) · [API.md](./API.md)
- [SECURITY.md](./SECURITY.md) · [TESTING.md](./TESTING.md) · [DECISIONS.md](./DECISIONS.md) · [DESIGN.md](./DESIGN.md)
- [SERVICE_REGISTRY.md](./SERVICE_REGISTRY.md) · [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) · [IMAGE_ATTRIBUTIONS.md](./IMAGE_ATTRIBUTIONS.md)
