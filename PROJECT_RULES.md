# Project Rules (`PROJECT_RULES.md`) — `Routefolio.`

## 1. Developer Ownership & Mentoring Workflow
- **Developer Personally Owns:** Product scope, branding/logo/typography/colors, architecture sign-off, DB schema & API design approvals, external console setups (Vercel, Render, Neon, Upstash, Google OAuth, Gemini), manual testing, Git/GitHub management, and deployments.
- **12-Step Major Implementation Loop (Mandatory for M1–M7):**
  1. Explain what we are building.
  2. Explain why it is required.
  3. Explain the underlying engineering concept.
  4. Present proposed architecture/implementation plan.
  5. List files to create/modify.
  6. Explain alternatives and trade-offs.
  7. **Wait for developer approval.**
  8. Implement approved changes.
  9. Explain generated code and request flow.
  10. Provide manual testing steps.
  11. Provide interview questions & answers.
  12. **Stop and wait for review before starting the next feature.**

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

## 4. Engineering Discipline
- Avoid unnecessary dependencies, premature microservices, or overengineering.
- Never run destructive commands, commit to Git, push to GitHub, or deploy without explicit developer approval.
- Keep `planning/` approved previews and assets untouched unless explicitly instructed.
