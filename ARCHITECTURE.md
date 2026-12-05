# System Architecture (`ARCHITECTURE.md`) — `Routefolio.`

**Version:** `0.1 (M0.10 Baseline)` · **Detailed M0.9 Diagrams:** [M0.9-SYSTEM-ARCHITECTURE.md](file:///d:/Projects/travel_platform/planning/architecture/M0.9-SYSTEM-ARCHITECTURE.md)

## 1. Architectural Pattern: Separate Frontend + Modular Monolith
Routefolio separates the **Next.js Frontend & BFF Proxy** (Vercel Hobby) from the **Node.js + Express + TypeScript Modular Monolith** (Render Free) backed by **Neon PostgreSQL (Prisma)** and **Upstash Redis Free** (with automatic PostgreSQL fallback).

- **Why Separate Frontend & Backend:** Demonstrates real-world distributed client/API boundaries, CORS/BFF cookie design, and cold-start handling in interviews without microservices complexity.
- **Why Modular Monolith (9 Domain Modules):** Keeps `auth`, `preferences`, `destinations`, `planner`, `trips`, `discovery`, `bookings`, `payments`, and `admin` cleanly decoupled in code while sharing ACID PostgreSQL transactions at ₹0.

## 2. End-to-End Request Flow
1. **Browser <-> Next.js BFF (`/api/bff/*`):** Communicates over HTTPS using first-party `HttpOnly; Secure; SameSite=Lax` opaque session cookies + `X-CSRF-Token` double-submit protection.
2. **Next.js BFF <-> Express (`/api/v1/*`):** BFF attaches `X-BFF-Timestamp`, `X-BFF-Nonce`, `X-BFF-Body-SHA256`, and `X-BFF-Signature` (HMAC-SHA256). Express verifies integrity, ±60s freshness, and single-use nonce anti-replay before routing.
3. **Express Module Layers:** `Route -> Middleware (Auth/RBAC/DemoIsolation/RateLimit/Zod) -> Controller -> Service -> Adapter / Prisma Repository`.

## 3. AI Orchestration & 3-Tier Fallback
1. Construct request strictly from whitelisted non-PII trip parameters (zero user/traveler identifiers) + defense-in-depth scrubbing.
2. Check configurable per-user AND global daily/minute provider quotas (`Upstash Redis` -> `PostgreSQL` fallback).
3. Check isolated cache (`public:` for unpersonalized queries; `actor:{type}:{id}:{prefVersion}:` for personalized plans).
4. Execute **Tier 1: Gemini Free** (Zod structured JSON + 1 repair retry) -> **Tier 2: Groq Free** (optional, if configured & within cap) -> **Tier 3: Deterministic Rule-Based Indian Planner** (always available offline/under rate limits).
5. Conversational refinements emit `pending_ai_patch` and require explicit user approval (`apply-suggestion`) before updating the trip plan.

## 4. Maps & Sandbox Travel Architecture
- **Maps:** Client-side `MapLibre GL JS` + `OpenFreeMap` vector tiles display numbered stop pins (never labelled as verified driving routes); external navigation links open `Google Maps URLs`. Missing coordinates or tile failures fall back cleanly to tabular day lists.
- **Discovery & Payments:** `Provider Adapter` serves 100 curated Indian destinations (scalable to 500+) + clearly badged sandbox stays/flights/trains/buses (`isSandbox: true`). Separate Booking FSM and Payment FSM transition atomically inside `prisma.$transaction` with `Idempotency-Key` and HMAC-signed simulated webhooks.

## 5. Cold-Start Resilience
Landing page triggers a silent `GET /api/bff/health` ping to wake Render Free (15m idle spin-down) and Neon Free (5m auto-suspend); user actions exceeding 2.5s surface a calm non-blocking waking message without losing form state.
