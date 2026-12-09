# Project Task Tracker (`TASKS.md`) — `Routefolio.`

## Milestone 0 — Discovery, Design & Architecture (`COMPLETE`)
- [x] `M0.1` Product scope, MVP boundaries, roles & feasibility finalized
- [x] `M0.2` Complete sitemap, essential vs optional pages & user journeys finalized
- [x] `M0.3` Brand name (`Routefolio.`), tagline, GitHub slug (`routefolio`) selected
- [x] `M0.4` Official Signature SVG logo marks created & preserved (`routefolio-brand-assets/`)
- [x] `M0.5` UI/UX benchmarks & MIT open-source references verified
- [x] `M0.6` Google Fonts (`Bricolage Grotesque`, `Plus Jakarta Sans`) & Deccan Forest palette locked
- [x] `M0.7` Design system & component showcase archived (`planning/previews/design-system.html`)
- [x] `M0.8` Landing page, Login/Sign Up & remaining page wireframes approved & archived (`planning/`)
- [x] `M0.9` System architecture, integer paise ER diagram, security & free-tier verification updated
- [x] `M0.10` Progressive documentation initialized & approved (14 root docs + `planning/` archive)

## Milestone 1 — Repository, Frontend & Backend Foundations (`COMPLETE`)
- [x] `M1.1` Git & GitHub repository (`routefolio`), root `.gitignore`, initial documentation commit, `main` and `develop` branches ready
- [x] `M1.2` Next.js frontend scaffold inside `frontend/` (`TypeScript`, `App Router`, `Tailwind CSS`, `ESLint`, `src/`, `@/*` alias, approved `Bricolage Grotesque` & `Plus Jakarta Sans` local SIL OFL fonts, `DESIGN.md` tokens; verified lint, `tsc --noEmit`, build & dev server)
- [x] `M1.3` Express + strict TypeScript backend setup inside `backend/` (`express`, `helmet`, `cors`, `dotenv`, `zod`, `tsx`), scripts & `.env.example`
- [x] `M1.4` Modular frontend (`src/components`, `lib`, `types`, `api/bff`) and backend (`config`, `middlewares`, `shared`, 9 domain `modules`) folder structure
- [x] `M1.5` `GET /api/v1/health` endpoint, centralized error handling (`AppError`, `404`, `ZodError`, malformed JSON) & startup security guard
- [x] `M1.6` Neon PostgreSQL config, Prisma `7.10.1` (`@prisma/adapter-pg`), 21-table schema (`*_paise`), constraints, indexes & tracked initial migration (`20261205181500_init`) applied cleanly
- [x] `M1.7` Expand catalog from 20 to 100 curated Indian destinations across 36 States/UTs (`curated_spots`: 308, verified Wikimedia Commons open-licensed photos & attributions, scalable regional shards)
- [x] `M1.8` Deterministic sandbox hotel (`300`) & transport (`641`) inventory + idempotent `prisma/seed.ts` (verified across 2 consecutive runs with zero duplicates)
- [x] `M1.9` ESLint + Prettier formatting across `frontend/` & `backend/`, GitHub Actions CI (`.github/workflows/ci.yml` without prod DB creds), SSL `verify-full` normalization & showcase fixture isolation
- [x] `M1.10` End-to-end M1 verification (`frontend` `/api/bff/health` -> `backend` `/api/v1/health` -> Neon PostgreSQL), `TASKS.md` & `README.md` finalized
## Milestone 2 — Authentication & Security (`COMPLETE`)
- [x] `M2.1` *(Batch 1)* Secure opaque sessions (`/api/v1/auth/me`, `/logout`, `/account`), `HttpOnly` cookie & signed double-submit CSRF (`rf_csrf` + `X-CSRF-Token`), Next.js BFF HMAC+timestamp+nonce anti-replay bridge, RBAC guards & Upstash Redis REST + PostgreSQL fallback rate limiter
- [x] `M2.2` *(Batch 2)* Google OAuth 2.0 PKCE+OIDC (`jose` JWKS+nonce verification & open-redirect protection), isolated per-visitor Demo Mobile OTP (`demo_otp_challenges`), 48h guest sessions & atomic guest draft merging, session rotation (`/session/rotate`), RBAC (`requireAdmin`), and consent-based `preferences` (`/api/v1/preferences`) using Neon PostgreSQL fallback (zero Redis required)
- [x] `M2.3` *(Batch 3)* Approved `/login` split-screen UI, `/auth/callback`, Google Sign-In + Demo OTP + Guest + Logout integration, protected routes (`/onboarding`, `/admin`, `/plan` draft/merge check), loading/error states, `GET /api/v1/admin/ping` RBAC endpoint & live manual Google OAuth verification on Neon PostgreSQL
## Milestone 3 — Core Visual Experience & Discovery Shell (`COMPLETE`)
- [x] `M3.1` Global design system, Deccan Forest & Limestone CSS tokens (`DESIGN.md` v1.1), accessible reusable UI kit (`frontend/src/components/ui/`), pre-sized local photography, and `/dev/design-system` preview verified
- [x] `M3.2` Auth-aware Navbar (`64px` desktop / `56px` mobile), mobile drawer, 4-column Footer layout shell, compact tooltip theme toggle, and aligned `/legal/privacy` & `/legal/terms` routes
- [x] `M3.3` Split Editorial Landing Page (`/`), dual-mode planner (`By destination` / `By budget`), featured curated destinations, AI planner preview, 3-step guide, and `/legal/photo-credits`
- [x] `M3.4` Curated destinations catalog (`/destinations`), backend catalog & detail endpoints (`/api/v1/destinations/*`), centralized catalog photo credits (`/legal/photo-credits`), and full catalog `/plan` handoff
- [x] `M3.5` Destination detail guide (`/destinations/[slug]`), related database recommendations, sandbox stay & transit benchmarks, Google Maps deep links, and wishlist preview sync
- [x] `M3.6` Saved destinations wishlist (`/saved`), backend `/api/v1/saved` sync, `/onboarding` travel preferences & session controls, `/how-it-works` planning guide, responsive layout & frontend finishing (`M3.6–M3.8` approved)
## Milestone 4 — AI Planner, Copilot & Saved Trips (`COMPLETE` · Live Gemini Key Pending Activation)
- [x] `M4` Quota-governed AI planner (`Gemini 3.5 Flash-Lite` Free Tier -> `Deterministic` Indian planner fallback), zero-PII prompt filtering, actor-isolated caching, `/plan` dual-mode studio & `Refine your trip` approval diff, `/trips`, `/trips/[tripId]`, and privacy-safe revocable `/trips/share/[shareToken]` *(functional implementation complete and verified via mocked Gemini + deterministic fallback; set `GEMINI_API_KEY` in `backend/.env` when ready for live Google AI Studio calls)*
- [ ] **M5:** Provider Adapter discovery (`/discover`) + MapLibre/OpenFreeMap interactive maps + Google Maps deep links
- [ ] **M6:** Atomic sandbox booking & internal payment simulator (`/bookings/*`), `/trips`, `/settings`, and minimal `/admin`
- [ ] **M7:** Security audit, automated unit/API/E2E tests, and ₹0 deployment (`Vercel Hobby` + `Render Free` + `Neon` + `Upstash`)
