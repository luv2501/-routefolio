# Testing Strategy (`TESTING.md`) — `Routefolio.`

**Version:** `0.1 (M0.10 Baseline)`

## 1. Testing Pyramid & Tooling (Zero-Cost Open Source)
- **Backend Unit & Integration:** Vitest (or Jest) + Supertest against isolated test PostgreSQL schema/mocked external AI adapters.
- **Frontend Unit & Component:** Vitest + React Testing Library + Zod contract checks.
- **End-to-End (M7):** Playwright covering critical happy paths & failure recovery.

## 2. Mandatory Security & Business-Logic Test Suites
1. **Money & Seed Consistency:** Verify all costs store integer **paise** (`100 paise = ₹1`), `bookings.total_paise === stay + transport + tax`, and `nights === (end_date - start_date)`.
2. **BFF Bridge & Anti-Replay:** Reject expired timestamps (`>60s`), tampered request bodies, missing HMAC signatures, and replayed nonces.
3. **RBAC & IDOR:** Verify `guest`, `demo_user`, and `user` receive `403` on `/api/v1/admin/*`; verify User A cannot read/edit/cancel User B's trips, bookings, or share revocations.
4. **Demo & Guest Isolation:** Verify concurrent Demo Visitor 1 & 2 cannot read each other's trips/bookings; verify expired demo/guest tokens fail closed.
5. **AI Privacy, Quotas & Fallback:** Assert zero PII reaches mocked Gemini client; assert personalized cache keys isolate across users; test Gemini `429` -> Groq/Deterministic fallback and explicit approval requirement before `pending_ai_patch` applies.
6. **Atomic Booking & Payment FSM:** Assert duplicate `POST /bookings` with the same `Idempotency-Key` returns one booking; assert duplicate payment webhook events do not double-confirm; assert client price overrides are ignored; assert `CANCELLED`/`EXPIRED` holds cannot transition to `CONFIRMED`.
7. **Accessibility & Responsive Smoke:** Keyboard focus navigation, `aria-pressed` wishlist controls, contrast verification, and zero horizontal overflow at `375px`, `768px`, and `1280px`.
