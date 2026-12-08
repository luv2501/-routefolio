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

## 4. Execution Efficiency & Credit Optimization
- Batch related changes before running verification.
- Run only relevant checks for modified files and affected functionality; do not repeatedly run successful tests unless subsequent changes could affect their results.
- Avoid full production builds after minor CSS, typography, or copy changes.
- Do not restart working development servers unnecessarily, and avoid repeated browser audits and screenshots of unchanged pages.
- Run the complete CI pipeline once at final milestone approval before committing, while preserving comprehensive testing for authentication, security, database, and payment-related changes.
- Reuse existing components and previously verified implementations.
- Keep progress updates and completion reports concise, and continue implementing, testing, and debugging independently without delegating routine terminal commands to the developer.
