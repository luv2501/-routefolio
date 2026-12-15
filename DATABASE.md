# Database Design (`DATABASE.md`) — `Routefolio.`

**Version:** `0.2 (M1.6–M1.8 Schema & 100-Destination Expansion)` · **Engine:** PostgreSQL (`Neon Free`) + Prisma ORM `7.10.1` (`@prisma/adapter-pg`) · **Baseline ER Diagram:** [M0.9-DATABASE-ER.md](file:///d:/Projects/travel_platform/planning/architecture/M0.9-DATABASE-ER.md)

## 1. Core Design Principles
- **Integer Paise Precision:** Every price, subtotal, tax, and budget column uses PostgreSQL `INTEGER` in **paise (`100 paise = ₹1`)** with `*_paise` naming to eliminate rounding drift.
- **Pooled vs Direct Connections:** Runtime Express queries connect through Neon's `-pooler` endpoint (`DATABASE_URL` via `@prisma/adapter-pg`); Prisma CLI migrations (`prisma.config.ts`) use `DIRECT_URL`.
- **Single Source of Truth:** `backend/prisma/schema.prisma`, `backend/prisma.config.ts`, and `backend/prisma/migrations/` define all models, enums, foreign keys, `CHECK` constraints, and indexes.

## 2. Domain Table Groups (19 Core Tables + 2 Fallback Tables)
1. **Identity & Sessions:** `users` (`USER | ADMIN | DEMO_USER`, `is_demo`, `demo_expires_at`), `auth_identities`, `sessions` (`token_hash`, `csrf_secret`, `expires_at`, `revoked_at`), `demo_otp_challenges` (`demo_phone`, `visitor_key`, `otp_hash`, `attempts`, `expires_at`).
2. **Preferences & Saved Places:** `user_preferences` (`opt_in_consent` default `false`, `version`), `saved_destinations` (composite PK `user_id, destination_id`).
3. **Curated Catalog, Open Reference Snapshots & Sandbox Inventory:** `destinations` (100 curated Indian destinations in `backend/prisma/data/destinations/`), `curated_spots`, `sandbox_hotels`, `sandbox_transports` (`FLIGHT | TRAIN | BUS`, audited against AAI/IATA airport directories, IRCTC railway station codes, and highway/mountain corridors in `backend/prisma/data/transport-registry.ts`). Complementary static JSON reference snapshots (`backend/prisma/data/ourairports-india.json` `CC0` and `backend/prisma/data/osm-hotel-references.json` `ODbL`) enrich real airport names/coordinates and real property locations (`isSimulatedBooking: false`) without mutating simulated booking IDs.
4. **Trip Planning & Revocable Sharing:** `trips` (`user_id` nullable for `guest_draft_token_hash` with 48h `guest_expires_at`, optional `title` via `20261210000000_add_trip_title`, optional FK bindings `selected_hotel_id` & `selected_transport_id` added via `20261210115638_transport_hubs_and_trip_selections`, `pending_ai_patch` JSONB), `trip_days`, `trip_stops`, `trip_shares` (`share_token`, `revoked_at`).
5. **Bookings, Payments & Audit:** `bookings` (`idempotency_key`, `status`, `hold_expires_at`, paise subtotals), `booking_items` (immutable price snapshots), `payment_orders` (`order_ref`, `amount_paise`, `status`, `mock_method`, `hmac_signature`), `payment_events` (unique `event_id`), `audit_logs`.
6. **PostgreSQL Fallback Tables:** `ai_response_cache` (actor-isolated AI responses plus `2h` Open-Meteo weather caches & `24h` OSRM driving geometry caches), `rate_limit_and_nonces` (sliding counters & BFF anti-replay nonces when Redis is unavailable).

## 3. Data Integrity & Cleanup Invariants
- **Atomic Booking Confirmation:** Inside `prisma.$transaction`, `payment_events` uniqueness blocks replay duplicates, `payment_orders` updates conditionally from `PENDING -> SUCCEEDED`, and `bookings` updates conditionally from `HELD -> CONFIRMED` (`hold_expires_at > now()`).
- **Guest & Demo Isolation + Lazy Cleanup:** Guest drafts expire after 48h and demo users expire after 24h; expired records are filtered out in queries and lazily pruned via indexed timestamps (`ON DELETE CASCADE`).
- **Database-Level Check Constraints:** Tracked initial migration enforces `*_paise >= 0`, `budget_low_paise <= budget_mid_paise <= budget_comfort_paise`, `total_paise = stay_subtotal_paise + transport_subtotal_paise + simulated_tax_paise`, `line_total_paise = quantity * unit_price_paise`, positive nights/travelers/durations, valid India coordinate bounds (`lat` `6.0..38.0`, `lng` `68.0..98.0`), and trip actor binding (`user_id` or non-null guest draft TTL).
