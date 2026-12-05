-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN', 'DEMO_USER');

-- CreateEnum
CREATE TYPE "AuthProvider" AS ENUM ('GOOGLE');

-- CreateEnum
CREATE TYPE "DestinationCategory" AS ENUM ('MOUNTAINS', 'BEACHES', 'HERITAGE', 'NATURE', 'SPIRITUAL', 'METRO');

-- CreateEnum
CREATE TYPE "IndiaRegion" AS ENUM ('NORTH', 'SOUTH', 'EAST', 'WEST', 'CENTRAL', 'NORTHEAST', 'ISLANDS');

-- CreateEnum
CREATE TYPE "StayTier" AS ENUM ('BUDGET', 'BALANCED', 'COMFORT');

-- CreateEnum
CREATE TYPE "TransportMode" AS ENUM ('FLIGHT', 'TRAIN', 'BUS');

-- CreateEnum
CREATE TYPE "PlanningMode" AS ENUM ('DESTINATION_FIRST', 'BUDGET_FIRST');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('DRAFT', 'HELD', 'CONFIRMED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "BookingItemType" AS ENUM ('HOTEL', 'TRANSPORT');

-- CreateEnum
CREATE TYPE "PaymentOrderStatus" AS ENUM ('INITIATED', 'PENDING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT,
    "display_name" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "demo_expires_at" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_identities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "provider" "AuthProvider" NOT NULL,
    "provider_account_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "csrf_secret" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "demo_otp_challenges" (
    "id" UUID NOT NULL,
    "demo_phone" TEXT NOT NULL,
    "visitor_key" TEXT NOT NULL,
    "otp_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "demo_otp_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_preferences" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "opt_in_consent" BOOLEAN NOT NULL DEFAULT false,
    "stay_tier" "StayTier" NOT NULL DEFAULT 'BALANCED',
    "transport_mode" TEXT NOT NULL DEFAULT 'ANY',
    "pace" TEXT NOT NULL DEFAULT 'BALANCED',
    "interests" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_destinations" (
    "user_id" UUID NOT NULL,
    "destination_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_destinations_pkey" PRIMARY KEY ("user_id","destination_id")
);

-- CreateTable
CREATE TABLE "destinations" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "region" "IndiaRegion" NOT NULL,
    "category" "DestinationCategory" NOT NULL,
    "secondary_categories" "DestinationCategory"[] DEFAULT ARRAY[]::"DestinationCategory"[],
    "summary" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "best_months" TEXT[],
    "ideal_nights_min" INTEGER NOT NULL DEFAULT 2,
    "ideal_nights_max" INTEGER NOT NULL DEFAULT 4,
    "nearest_hub_city" TEXT NOT NULL,
    "budget_low_paise" INTEGER NOT NULL,
    "budget_mid_paise" INTEGER NOT NULL,
    "budget_comfort_paise" INTEGER NOT NULL,
    "budget_notes" TEXT NOT NULL,
    "activities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "image_url" TEXT NOT NULL,
    "image_source_page" TEXT NOT NULL,
    "image_attribution" TEXT NOT NULL,
    "image_license" TEXT NOT NULL,
    "image_license_url" TEXT NOT NULL,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "destinations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curated_spots" (
    "id" UUID NOT NULL,
    "destination_id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "default_duration_mins" INTEGER NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "source_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "curated_spots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sandbox_hotels" (
    "id" UUID NOT NULL,
    "destination_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tier" "StayTier" NOT NULL,
    "locality" TEXT NOT NULL,
    "price_per_night_paise" INTEGER NOT NULL,
    "amenities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_sandbox" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sandbox_hotels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sandbox_transports" (
    "id" UUID NOT NULL,
    "destination_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "origin_city" TEXT NOT NULL,
    "mode" "TransportMode" NOT NULL,
    "carrier_name" TEXT NOT NULL,
    "departure_time" TEXT NOT NULL,
    "duration_mins" INTEGER NOT NULL,
    "price_per_person_paise" INTEGER NOT NULL,
    "is_sandbox" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sandbox_transports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trips" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "guest_draft_token_hash" TEXT,
    "guest_expires_at" TIMESTAMP(3),
    "destination_id" UUID NOT NULL,
    "origin_city" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "nights" INTEGER NOT NULL,
    "travelers_count" INTEGER NOT NULL,
    "planning_mode" "PlanningMode" NOT NULL,
    "est_stay_travel_paise" INTEGER NOT NULL,
    "recommendation_reason" TEXT,
    "pending_ai_patch" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_days" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "day_number" INTEGER NOT NULL,
    "trip_date" DATE NOT NULL,

    CONSTRAINT "trip_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_stops" (
    "id" UUID NOT NULL,
    "trip_day_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "time_slot" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "is_ai_generated" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "trip_stops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_shares" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "share_token" TEXT NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trip_shares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "trip_id" UUID,
    "idempotency_key" TEXT NOT NULL,
    "booking_ref" TEXT NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'DRAFT',
    "stay_subtotal_paise" INTEGER NOT NULL,
    "transport_subtotal_paise" INTEGER NOT NULL,
    "simulated_tax_paise" INTEGER NOT NULL,
    "total_paise" INTEGER NOT NULL,
    "lead_traveler_name" TEXT NOT NULL,
    "hold_expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_items" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "item_type" "BookingItemType" NOT NULL,
    "sandbox_hotel_id" UUID,
    "sandbox_transport_id" UUID,
    "title_snapshot" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price_paise" INTEGER NOT NULL,
    "line_total_paise" INTEGER NOT NULL,

    CONSTRAINT "booking_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_orders" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "order_ref" TEXT NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "status" "PaymentOrderStatus" NOT NULL DEFAULT 'INITIATED',
    "mock_method" TEXT NOT NULL,
    "hmac_signature" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_events" (
    "id" UUID NOT NULL,
    "payment_order_id" UUID NOT NULL,
    "event_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_user_id" UUID,
    "actor_is_demo" BOOLEAN NOT NULL DEFAULT false,
    "action" TEXT NOT NULL,
    "resource_type" TEXT NOT NULL,
    "resource_id" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_response_cache" (
    "cache_key" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_response_cache_pkey" PRIMARY KEY ("cache_key")
);

-- CreateTable
CREATE TABLE "rate_limit_and_nonces" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rate_limit_and_nonces_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_is_demo_demo_expires_at_idx" ON "users"("is_demo", "demo_expires_at");

-- CreateIndex
CREATE INDEX "users_role_is_active_idx" ON "users"("role", "is_active");

-- CreateIndex
CREATE INDEX "auth_identities_user_id_idx" ON "auth_identities"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "auth_identities_provider_provider_account_id_key" ON "auth_identities"("provider", "provider_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE INDEX "demo_otp_challenges_visitor_key_demo_phone_expires_at_idx" ON "demo_otp_challenges"("visitor_key", "demo_phone", "expires_at");

-- CreateIndex
CREATE INDEX "demo_otp_challenges_expires_at_idx" ON "demo_otp_challenges"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "user_preferences_user_id_key" ON "user_preferences"("user_id");

-- CreateIndex
CREATE INDEX "saved_destinations_destination_id_idx" ON "saved_destinations"("destination_id");

-- CreateIndex
CREATE UNIQUE INDEX "destinations_slug_key" ON "destinations"("slug");

-- CreateIndex
CREATE INDEX "destinations_category_is_active_idx" ON "destinations"("category", "is_active");

-- CreateIndex
CREATE INDEX "destinations_region_is_active_idx" ON "destinations"("region", "is_active");

-- CreateIndex
CREATE INDEX "destinations_state_is_active_idx" ON "destinations"("state", "is_active");

-- CreateIndex
CREATE INDEX "destinations_name_idx" ON "destinations"("name");

-- CreateIndex
CREATE INDEX "destinations_budget_low_paise_budget_mid_paise_idx" ON "destinations"("budget_low_paise", "budget_mid_paise");

-- CreateIndex
CREATE INDEX "destinations_is_featured_is_active_idx" ON "destinations"("is_featured", "is_active");

-- CreateIndex
CREATE INDEX "curated_spots_destination_id_is_active_idx" ON "curated_spots"("destination_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "curated_spots_destination_id_slug_key" ON "curated_spots"("destination_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "sandbox_hotels_code_key" ON "sandbox_hotels"("code");

-- CreateIndex
CREATE INDEX "sandbox_hotels_destination_id_tier_is_active_idx" ON "sandbox_hotels"("destination_id", "tier", "is_active");

-- CreateIndex
CREATE INDEX "sandbox_hotels_price_per_night_paise_idx" ON "sandbox_hotels"("price_per_night_paise");

-- CreateIndex
CREATE UNIQUE INDEX "sandbox_transports_code_key" ON "sandbox_transports"("code");

-- CreateIndex
CREATE INDEX "sandbox_transports_destination_id_origin_city_mode_is_activ_idx" ON "sandbox_transports"("destination_id", "origin_city", "mode", "is_active");

-- CreateIndex
CREATE INDEX "sandbox_transports_origin_city_mode_is_active_idx" ON "sandbox_transports"("origin_city", "mode", "is_active");

-- CreateIndex
CREATE INDEX "sandbox_transports_price_per_person_paise_idx" ON "sandbox_transports"("price_per_person_paise");

-- CreateIndex
CREATE INDEX "trips_user_id_idx" ON "trips"("user_id");

-- CreateIndex
CREATE INDEX "trips_guest_draft_token_hash_guest_expires_at_idx" ON "trips"("guest_draft_token_hash", "guest_expires_at");

-- CreateIndex
CREATE INDEX "trips_guest_expires_at_idx" ON "trips"("guest_expires_at");

-- CreateIndex
CREATE INDEX "trips_destination_id_idx" ON "trips"("destination_id");

-- CreateIndex
CREATE UNIQUE INDEX "trip_days_trip_id_day_number_key" ON "trip_days"("trip_id", "day_number");

-- CreateIndex
CREATE INDEX "trip_stops_trip_day_id_sort_order_idx" ON "trip_stops"("trip_day_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "trip_shares_share_token_key" ON "trip_shares"("share_token");

-- CreateIndex
CREATE INDEX "trip_shares_trip_id_revoked_at_idx" ON "trip_shares"("trip_id", "revoked_at");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_idempotency_key_key" ON "bookings"("idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_booking_ref_key" ON "bookings"("booking_ref");

-- CreateIndex
CREATE INDEX "bookings_user_id_status_idx" ON "bookings"("user_id", "status");

-- CreateIndex
CREATE INDEX "bookings_status_hold_expires_at_idx" ON "bookings"("status", "hold_expires_at");

-- CreateIndex
CREATE INDEX "booking_items_booking_id_idx" ON "booking_items"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_orders_order_ref_key" ON "payment_orders"("order_ref");

-- CreateIndex
CREATE INDEX "payment_orders_booking_id_status_idx" ON "payment_orders"("booking_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "payment_events_event_id_key" ON "payment_events"("event_id");

-- CreateIndex
CREATE INDEX "payment_events_payment_order_id_idx" ON "payment_events"("payment_order_id");

-- CreateIndex
CREATE INDEX "audit_logs_actor_user_id_created_at_idx" ON "audit_logs"("actor_user_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_resource_type_resource_id_idx" ON "audit_logs"("resource_type", "resource_id");

-- CreateIndex
CREATE INDEX "ai_response_cache_expires_at_idx" ON "ai_response_cache"("expires_at");

-- CreateIndex
CREATE INDEX "rate_limit_and_nonces_expires_at_idx" ON "rate_limit_and_nonces"("expires_at");

-- AddForeignKey
ALTER TABLE "auth_identities" ADD CONSTRAINT "auth_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_destinations" ADD CONSTRAINT "saved_destinations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_destinations" ADD CONSTRAINT "saved_destinations_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "destinations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "curated_spots" ADD CONSTRAINT "curated_spots_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "destinations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sandbox_hotels" ADD CONSTRAINT "sandbox_hotels_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "destinations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sandbox_transports" ADD CONSTRAINT "sandbox_transports_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "destinations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "destinations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_days" ADD CONSTRAINT "trip_days_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_trip_day_id_fkey" FOREIGN KEY ("trip_day_id") REFERENCES "trip_days"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_shares" ADD CONSTRAINT "trip_shares_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_sandbox_hotel_id_fkey" FOREIGN KEY ("sandbox_hotel_id") REFERENCES "sandbox_hotels"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_sandbox_transport_id_fkey" FOREIGN KEY ("sandbox_transport_id") REFERENCES "sandbox_transports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_payment_order_id_fkey" FOREIGN KEY ("payment_order_id") REFERENCES "payment_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Domain Integrity Check Constraints (Routefolio Integer Paise & Isolation Invariants)
ALTER TABLE "destinations"
  ADD CONSTRAINT "chk_destinations_paise_order" CHECK ("budget_low_paise" >= 0 AND "budget_low_paise" <= "budget_mid_paise" AND "budget_mid_paise" <= "budget_comfort_paise"),
  ADD CONSTRAINT "chk_destinations_nights_range" CHECK ("ideal_nights_min" >= 1 AND "ideal_nights_max" >= "ideal_nights_min"),
  ADD CONSTRAINT "chk_destinations_india_coords" CHECK ("lat" BETWEEN 6.0 AND 38.0 AND "lng" BETWEEN 68.0 AND 98.0);

ALTER TABLE "curated_spots"
  ADD CONSTRAINT "chk_curated_spots_valid" CHECK ("default_duration_mins" > 0 AND "lat" BETWEEN 6.0 AND 38.0 AND "lng" BETWEEN 68.0 AND 98.0);

ALTER TABLE "sandbox_hotels"
  ADD CONSTRAINT "chk_sandbox_hotels_positive_paise" CHECK ("price_per_night_paise" > 0);

ALTER TABLE "sandbox_transports"
  ADD CONSTRAINT "chk_sandbox_transports_positive" CHECK ("duration_mins" > 0 AND "price_per_person_paise" > 0);

ALTER TABLE "trips"
  ADD CONSTRAINT "chk_trips_dates_and_money" CHECK ("nights" >= 1 AND "end_date" > "start_date" AND "travelers_count" >= 1 AND "est_stay_travel_paise" >= 0),
  ADD CONSTRAINT "chk_trips_actor_bound" CHECK ("user_id" IS NOT NULL OR ("guest_draft_token_hash" IS NOT NULL AND "guest_expires_at" IS NOT NULL));

ALTER TABLE "trip_days"
  ADD CONSTRAINT "chk_trip_days_positive_day" CHECK ("day_number" >= 1);

ALTER TABLE "bookings"
  ADD CONSTRAINT "chk_bookings_paise_sum" CHECK ("stay_subtotal_paise" >= 0 AND "transport_subtotal_paise" >= 0 AND "simulated_tax_paise" >= 0 AND "total_paise" = "stay_subtotal_paise" + "transport_subtotal_paise" + "simulated_tax_paise");

ALTER TABLE "booking_items"
  ADD CONSTRAINT "chk_booking_items_line_sum" CHECK ("quantity" >= 1 AND "unit_price_paise" >= 0 AND "line_total_paise" = "quantity" * "unit_price_paise");

ALTER TABLE "payment_orders"
  ADD CONSTRAINT "chk_payment_orders_non_negative" CHECK ("amount_paise" >= 0);

ALTER TABLE "demo_otp_challenges"
  ADD CONSTRAINT "chk_demo_otp_non_negative_attempts" CHECK ("attempts" >= 0);