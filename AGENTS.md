# AI Agent Guidelines (`AGENTS.md`) — `Routefolio.`

Instructions for AI coding assistants working in `d:\Projects\travel_platform`.

## 1. Mandatory Behavioral Constraints
- Follow `PROJECT_RULES.md` and `DESIGN.md` strictly on every task.
- Do **not** execute `git init`, `git commit`, `git push`, or deployment commands unless explicitly instructed by the developer.
- Do **not** alter `routefolio-brand-assets/` or overwrite approved files inside `planning/`.
- Do **not** start an unapproved milestone batch; implement approved batches sequentially, verify each subtask before advancing, and stop if an unresolved blocker appears.

## 2. Code & Architecture Standards
- **Frontend (`frontend/`):** Next.js App Router, TypeScript (`strict`), Tailwind CSS, `shadcn/ui`, Radix UI, Lucide Icons. Keep `Bricolage Grotesque` + `Plus Jakarta Sans` ONLY. Never bypass the BFF proxy (`/api/bff/*`) for authenticated REST calls.
- **Backend (`backend/`):** Node.js + Express + TypeScript Modular Monolith organized strictly into the 9 approved domain modules (`auth`, `preferences`, `destinations`, `planner`, `trips`, `discovery`, `bookings`, `payments`, `admin`).
- **Money Standard:** Always compute, validate, and store money as **integer paise (`Int`, `*_paise`)** on the backend; format to `₹` only in UI display helpers.
- **AI Privacy & Caching:** Send only whitelisted non-PII travel constraints to Gemini/Groq; isolate personalized cache keys per `userId`/`demoUserId` and `preference.version`; require explicit user approval (`apply-suggestion`) before mutating saved trip plans.
- **State Transitions:** Execute booking and payment state transitions atomically inside `prisma.$transaction` with idempotency keys and deduplicated event logs.

## 3. Verification & Documentation Hygiene
- Only report test passes, builds, or command outputs directly observed after your latest edit.
- Update progressive docs (`ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `SECURITY.md`, `TESTING.md`, `TASKS.md`, `DECISIONS.md`, `SERVICE_REGISTRY.md`, `THIRD_PARTY_NOTICES.md`, `README.md`) whenever code changes alter contracts, dependencies, or services.

## 4. Strict Credit-Saving Execution Rules
- Use the minimum necessary reasoning and tool calls.
- Focus primarily on code implementation and complex debugging; reuse existing components and previously verified implementations.
- Do not perform external API research unless explicitly requested.
- Do not perform browser testing, screenshot capture, or visual audits automatically.
- Delegate routine terminal commands, server startup, server restarts, and manual UI verification to the developer, providing exact commands and expected results whenever manual execution is required.
- Do not repeatedly scan unchanged files, and reuse previous successful test results.
- Batch related code changes before verification, run only essential tests affected by code changes, and do not repeat successful lint, typecheck, or build commands unnecessarily.
- Delegate full CI verification to GitHub Actions (while never compromising security, data integrity, authentication, database, or payment verification).
- Avoid lengthy explanations and redundant completion reports; stop when manual input or approval is required.
