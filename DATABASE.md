# Database Design (`DATABASE.md`) — `Routefolio.`

**Version:** `0.1 (M0.10 Baseline)` · **Engine:** PostgreSQL (`Neon Free`) + Prisma ORM · **ER Diagram:** [M0.9-DATABASE-ER.md](file:///d:/Projects/travel_platform/planning/architecture/M0.9-DATABASE-ER.md)

## 1. Core Design Principles
- **Integer Paise Precision:** Every price, subtotal, tax, and budget column uses PostgreSQL `INTEGER` in **paise (`100 paise = ₹1`)** with `*_paise` naming to eliminate rounding drift.
- **Pooled vs Direct Connections:** Runtime Express queries connect through Neon's `-pooler` endpoint (`DATABASE_URL`); schema migrations use `DIRECT_URL`.
- **Single Source of Truth:** `backend/prisma/schema.prisma` defines all models, enums, foreign keys, and indexes.

## 2. Domain Table Groups (19 Core Tables + 2 Fallback Tables)
1. **Identity & Sessions:** `users` (`USER | ADMIN | DEMO_USER`, `is_demo`, `demo_expires_at`), `auth_identities`, `sessions` (`token_hash`, `csrf_secret`, `expires_at`, `revoked_at`), `demo_otp_challenges` (`demo_phone`, `visitor_key`, `otp_hash`, `attempts`, `expires_at`).
2. **Preferences & Saved Places:** `user_preferences` (`opt_in_consent` default `false`, `version`), `saved_destinations` (composite PK `user_id, destination_id`).
3. **Curated Catalog & Sandbox Inventory:** `destinations` (20 curated Indian places, budget bands in paise, lat/lng), `curated_spots`, `sandbox_hotels`, `sandbox_transports` (`FLIGHT | TRAIN | BUS`).
4. **Trip Planning & Revocable Sharing:** `trips` (`user_id` nullable for `guest_draft_token_hash` with 48h `guest_expires_at`, `pending_ai_patch` JSONB), `trip_days`, `trip_stops`, `trip_shares` (`share_token`, `revoked_at`).
5. **Bookings, Payments & Audit:** `bookings` (`idempotency_key`, `status`, `hold_expires_at`, paise subtotals), `booking_items` (immutable price snapshots), `payment_orders` (`order_ref`, `amount_paise`, `status`, `mock_method`, `hmac_signature`), `payment_events` (unique `event_id`), `audit_logs`.
6. **PostgreSQL Fallback Tables:** `ai_response_cache` (actor-isolated `cache_key`), `rate_limit_and_nonces` (sliding counters & BFF anti-replay nonces when Redis is unavailable).

## 3. Data Integrity & Cleanup Invariants
- **Atomic Booking Confirmation:** Inside `prisma.$transaction`, `payment_events` uniqueness blocks replay duplicates, `payment_orders` updates conditionally from `PENDING -> SUCCEEDED`, and `bookings` updates conditionally from `HELD -> CONFIRMED` (`hold_expires_at > now()`).
- **Guest & Demo Isolation + Lazy Cleanup:** Guest drafts expire after 48h and demo users expire after 24h; expired records are filtered out in queries and lazily pruned via indexed timestamps (`ON DELETE CASCADE`).
- **Seed Consistency:** Seeded trip plans and sample bookings strictly match `nights === (end_date - start_date)`, continuous `day_number` rows, and exact paise sums.
