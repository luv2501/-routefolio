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

## 3. AI Orchestration & Multi-Provider Fallback Chain
1. Construct request strictly from whitelisted non-PII trip constraints (`aiPrivacy.ts`) grounded in PostgreSQL curated attractions, sandbox inventory gateways, routing constraints (`island/ferry` vs mainland roads), and live **Open-Meteo** weather summaries within the 16-day forecast horizon, plus defense-in-depth scrubbing (`containsPiiSignals`).
2. Check configurable per-user AND global daily/minute provider quotas (`Upstash Redis` -> `PostgreSQL` fallback).
3. Check isolated cache (`public:` for unpersonalized queries; `actor:{type}:{id}:{prefVersion}:` with operation `"budget_match" | "generate_plan" | "copilot_suggest"`).
4. Execute **`ChainedAiPlannerProvider` (`Gemini Free -> Groq Free -> OpenRouter Free`)** via Zod-validated JSON mode + single repair retry -> **Deterministic Rule-Based Indian Planner** (supports budget recommendations, destination day plans, pacing edits, and named attraction replacement cleanly offline).
5. Conversational refinements emit `pending_ai_patch` across both `/plan` and `/trips/[tripId]` and require explicit user approval (`apply-suggestion`) before updating saved trip days/stops.

## 4. Maps, Discovery & Hybrid Real-Data Architecture
- **Interactive Maps (`M5.2`–`M5.3`):** Client-side lazy-loaded `MapLibre GL JS` + `OpenFreeMap` (`liberty` natural light / `dark` dark vector styles, zero API key) renders numbered destination & attraction markers (`Explore <Destination>` / `Day <N> in <Destination>`, `"Show all places"` button, single compact footer attribution without `(ⓘ)` popup clutter or raw lat/lng exposure) on `/destinations/[slug]`, `/plan`, `/trips/[tripId]`, and `/discover` gateway terminal maps.
- **Hybrid Real-Data Adapters (`M5.3`):**
  - **Open-Meteo Weather (`weather.service.ts`):** `GET /api/v1/discovery/weather` returns live current conditions + up to 16-day daily min/max/rain forecasts via Zod validation, `4.5s` timeout, global RPM rate guard, and `2h` PostgreSQL cache (`AiResponseCache`), refusing to fabricate forecasts outside the 16-day window.
  - **OSRM Road Routing (`routing.service.ts`):** `POST /api/v1/discovery/route-geometry` proxies OSRM driving geometry with a `24h` PostgreSQL cache, `1.1s` upstream spacing (`<= 1 req/sec`), `3.5s` timeout, mainland-only guard (skips Andaman/Lakshadweep islands and ferry/flight legs), explicit `isTrafficAware: false` disclosure, and graceful fallback to clearly labeled illustrative pin order.
  - **Static Reference Snapshots (`referenceData.ts`):** Enriches IATA airport names/coordinates from `OurAirports` (`CC0`, 165 Indian airports) and surfaces curated `OpenStreetMap` (`ODbL`) real property locations on `/destinations/[slug]` and `/discover` strictly separated (`isSimulatedBooking: false`, zero fabricated rates/ratings/photos) from sandbox stays & transport (`isSandbox: true`).

## 5. Cold-Start Resilience
Landing page triggers a silent `GET /api/bff/health` ping to wake Render Free (15m idle spin-down) and Neon Free (5m auto-suspend); user actions exceeding 2.5s surface a calm non-blocking waking message without losing form state.
