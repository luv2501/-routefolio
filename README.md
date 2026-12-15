# Routefolio. — *Carving routes, creating memories.*

An AI-first domestic Indian travel planning and sandbox booking platform built as an interview-ready **Modular Monolith** at a strict **₹0 operational cost**.

> **Status:** Milestones 0–4 (`COMPLETE` — functional implementation verified across `/plan`, `/trips`, `/trips/[tripId]`, `/trips/share/[shareToken]` using Deterministic fallback & mocked Gemini; live Gemini activation pending manual `GEMINI_API_KEY` setup) · **Milestone 5 (`COMPLETE` across Batches 1–3)** — `/discover` Sandbox Stays, Flights, Trains & Buses + lazy-loaded `MapLibre GL JS` / `OpenFreeMap liberty & dark` maps + live **Open-Meteo** weather forecasts + cached **OSRM** road route geometry + **OurAirports** (`CC0`) & **OpenStreetMap** (`ODbL`) real property references; next: M6 (Sandbox Booking & Payment Simulator).

## Key Capabilities (Planned MVP)
- **Dual-Mode Planning:** Destination-First and Budget-First (Stay + Travel estimates only) grounded across **20 curated Indian destinations** with explicit *"Why recommended"* rationale.
- **Trip Plan Studio:** Manual stop editing + conversational AI suggestions (with mandatory user approval before applying), interactive **MapLibre + OpenFreeMap** pins, external **Google Maps** links, and revocable PII-free share links.
- **Sandbox Discovery & Checkout:** Clearly-labelled simulated Indian hotels, flights, trains, and buses behind a Provider Adapter, atomic booking & payment state machines (integer **paise** arithmetic), idempotency keys, and an internal deterministic payment simulator.
- **Security & Isolation:** Next.js BFF first-party `HttpOnly` cookies + CSRF + HMAC/nonce anti-replay bridge to Express, Google OAuth, isolated per-visitor Demo OTP, RBAC, IDOR checks, and zero PII sent to external AI providers.

## Tech Stack (Strict ₹0 Verified)
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, `shadcn/ui`, Radix UI, MapLibre GL JS -> **Vercel Hobby**
- **Backend:** Node.js, Express, TypeScript (9-Module Modular Monolith) -> **Render Free**
- **Database & Cache:** PostgreSQL + Prisma (**Neon Free**) · **Upstash Redis Free** (with PostgreSQL fallback)
- **AI:** Gemini API Free Tier (primary) -> Groq Free Tier (optional fallback) -> Deterministic Rule-Based Planner

## Repository Map
- `frontend/` — Next.js App Router + TypeScript + Tailwind CSS web app & `/api/bff/*` proxy scaffold
- `backend/` — Express + strict TypeScript 9-module Modular Monolith REST API (`GET /api/v1/health`)
- `routefolio-brand-assets/` — Official Signature SVG logo marks
- `planning/` — Approved offline HTML previews (`landing-page.html`, `login-signup.html`, `design-system.html`), local SIL OFL fonts, CC-licensed Indian photos, screenshots, wireframes, and M0.9 architecture files
- Root Specs: `SRS.md`, `DESIGN.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `SECURITY.md`, `TESTING.md`, `TASKS.md`, `DECISIONS.md`, `SERVICE_REGISTRY.md`, `THIRD_PARTY_NOTICES.md`, `PROJECT_RULES.md`, `AGENTS.md`
