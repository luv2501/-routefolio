# Project Rules (`PROJECT_RULES.md`) — `Routefolio.`

## 1. Developer Ownership & Batch Implementation Workflow
- **Developer Personally Owns:** Product scope, branding/logo/typography/colors, architecture sign-off, DB schema & API design approvals, external console setups (Vercel, Render, Neon, Upstash, Google OAuth, Gemini), manual testing, Git/GitHub management, and deployments.
- **Batch-Based Implementation Mode (M1–M7):**
  - Execute approved milestone batches sequentially, verifying each subtask before moving to the next.
  - Diagnose and fix code, type, and test errors cleanly without disabling TypeScript strict mode, suppressing errors, or bypassing security checks.
  - Stop immediately when manual input, credential setup, or approval is required; mark tasks complete in `TASKS.md` only after verified results.
  - Report concisely per batch: completed tasks, changed files, observed test results, required manual actions, and important technical decisions.

## 2. Strict ₹0 Budget & Free-Tier Rules
- **Zero Spend:** Never activate billing, add credit cards, use paid templates/APIs, or rely on expiring promotional trials.
- **Verify Before Adopting:** Check official pricing, free-tier caps, eligibility, and licenses in `SERVICE_REGISTRY.md` before integrating any service or external UI snippet.
- **No Copyleft Contamination:** Never copy source code from AGPL-3.0 repositories (e.g., `TREK`, `Turistar`). Document all MIT/ISC/CC/SIL OFL notices in `THIRD_PARTY_NOTICES.md`.

## 3. Honesty, Privacy & Security Guardrails
- Never expose secrets, `.env` values, tokens, or PII in code, logs, client responses, or AI prompts.
- Never transmit personal or sensitive user data to external AI providers (Gemini/Groq).
- Never accept real card numbers, CVVs, PINs, or live UPI credentials; live payment keys must be blocked at startup.
- Never present simulated availability, AI estimates, or straight-line map connections as verified live bookings or verified driving routes.
- Never bypass auth, RBAC, IDOR ownership checks, CSRF checks, or demo-session isolation.

## 4. Engineering & Verification Discipline
- Avoid unnecessary dependencies, premature microservices, or overengineering.
- Never run destructive commands, commit to Git, push to GitHub, or deploy without explicit developer approval.
- Keep `planning/` approved previews and assets untouched unless explicitly instructed.
- **Strict Credit-Saving Execution Rules:** Use minimum necessary reasoning and tool calls, focus primarily on code implementation and complex debugging, avoid external API research unless requested, avoid automatic browser testing/screenshots/visual audits, and delegate routine terminal commands, server startups/restarts, and manual UI verification to the developer with exact commands and expected results.
- Batch related changes before verification, do not rescan unchanged files, reuse prior passing test results, run only essential affected tests, do not repeat passing lint/typecheck/build commands, delegate full CI verification to GitHub Actions, keep explanations concise, and stop when manual input or approval is required — never compromising security, data integrity, or essential functionality.
