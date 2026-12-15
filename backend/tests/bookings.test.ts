import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import type { AuthContext } from "../src/middlewares/auth.js";
import {
  bookingIdParamsSchema,
  createBookingSchema,
  idempotencyKeySchema,
} from "../src/modules/bookings/bookings.schema.js";
import type {
  BookingsDataClient,
  BookingsTxClient,
} from "../src/modules/bookings/bookings.service.js";
import { computeBffSignature, sha256Hex } from "../src/shared/hmac.js";

const TEST_BFF_SECRET = "test-bookings-bff-secret-min-32-chars-01";

const USER_A_ID = "11111111-1111-4111-8111-111111111111";
const USER_B_ID = "22222222-2222-4222-8222-222222222222";
const TRIP_A_ID = "33333333-3333-4333-8333-333333333333";
const HOTEL_ACTIVE_ID = "44444444-4444-4444-8444-444444444444";
const HOTEL_INACTIVE_ID = "55555555-5555-4555-8555-555555555555";
const TRANSPORT_ACTIVE_ID = "66666666-6666-4666-8666-666666666666";

function makeAuth(userId: string, isDemo = false): AuthContext {
  return {
    sessionId: crypto.randomUUID(),
    userId,
    role: isDemo ? "DEMO_USER" : "USER",
    isDemo,
    displayName: isDemo ? "Demo Traveler" : "Verified Traveler",
    email: isDemo ? null : "traveler@example.com",
    demoExpiresAt: isDemo ? new Date(Date.now() + 86_400_000) : null,
    sessionExpiresAt: new Date(Date.now() + 86_400_000),
  };
}

function createInMemoryBookingsDb(clock: { current: Date }) {
  const hotels = [
    {
      id: HOTEL_ACTIVE_ID,
      code: "HTL-UDR-001",
      name: "Pichola Courtyard Stay",
      pricePerNightPaise: 450_000, // Rs 4,500
      isActive: true,
      isSandbox: true,
      destination: { id: "dest-udaipur", name: "Udaipur" },
    },
    {
      id: HOTEL_INACTIVE_ID,
      code: "HTL-UDR-999",
      name: "Retired Heritage Stay",
      pricePerNightPaise: 300_000,
      isActive: false,
      isSandbox: true,
      destination: { id: "dest-udaipur", name: "Udaipur" },
    },
  ];

  const transports = [
    {
      id: TRANSPORT_ACTIVE_ID,
      code: "6E-2141",
      carrierName: "IndiGo Sandbox",
      mode: "FLIGHT" as const,
      originCity: "Delhi",
      arrivalCity: "Udaipur",
      pricePerPersonPaise: 520_000, // Rs 5,200 one-way
      isActive: true,
      isSandbox: true,
      destination: { id: "dest-udaipur", name: "Udaipur" },
    },
  ];

  const trips = [
    {
      id: TRIP_A_ID,
      userId: USER_A_ID,
      nights: 3,
      destinationId: "dest-udaipur",
      userActive: true,
    },
  ];

  const bookings: Array<{
    id: string;
    userId: string;
    tripId: string | null;
    idempotencyKey: string;
    bookingRef: string;
    status: "DRAFT" | "HELD" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
    staySubtotalPaise: number;
    transportSubtotalPaise: number;
    simulatedTaxPaise: number;
    totalPaise: number;
    leadTravelerName: string;
    holdExpiresAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    items: Array<{
      id: string;
      itemType: "HOTEL" | "TRANSPORT";
      sandboxHotelId: string | null;
      sandboxTransportId: string | null;
      titleSnapshot: string;
      quantity: number;
      unitPricePaise: number;
      lineTotalPaise: number;
    }>;
  }> = [];

  const auditLogs: unknown[] = [];

  const txClient: BookingsTxClient = {
    trip: {
      async findFirst({ where }) {
        const match = trips.find(
          (t) => t.id === where.id && t.userId === where.userId && t.userActive
        );
        return match
          ? { id: match.id, nights: match.nights, destinationId: match.destinationId }
          : null;
      },
    },
    sandboxHotel: {
      async findFirst({ where }) {
        return (
          hotels.find(
            (h) =>
              h.id === where.id &&
              (where.isActive === undefined || h.isActive === where.isActive)
          ) ?? null
        );
      },
    },
    sandboxTransport: {
      async findFirst({ where }) {
        return (
          transports.find(
            (t) =>
              t.id === where.id &&
              (where.isActive === undefined || t.isActive === where.isActive)
          ) ?? null
        );
      },
    },
    booking: {
      async findFirst({ where }) {
        const match = bookings.find((b) => {
          if (where.id && b.id !== where.id) return false;
          if (where.userId && b.userId !== where.userId) return false;
          if (where.idempotencyKey && b.idempotencyKey !== where.idempotencyKey)
            return false;
          if (where.bookingRef && b.bookingRef !== where.bookingRef) return false;
          return true;
        });
        return match ? structuredClone(match) : null;
      },
      async findMany({ where }) {
        return bookings
          .filter((b) => !where.userId || b.userId === where.userId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((b) => structuredClone(b));
      },
      async create({ data }) {
        const bookingId = crypto.randomUUID();
        const nestedItems =
          (data.items as { create?: Array<Record<string, unknown>> } | undefined)
            ?.create ?? [];
        const record = {
          id: bookingId,
          userId: String(data.userId),
          tripId: (data.tripId as string | null) ?? null,
          idempotencyKey: String(data.idempotencyKey),
          bookingRef: String(data.bookingRef),
          status: data.status as "HELD",
          staySubtotalPaise: Number(data.staySubtotalPaise),
          transportSubtotalPaise: Number(data.transportSubtotalPaise),
          simulatedTaxPaise: Number(data.simulatedTaxPaise),
          totalPaise: Number(data.totalPaise),
          leadTravelerName: String(data.leadTravelerName),
          holdExpiresAt: (data.holdExpiresAt as Date | null) ?? null,
          createdAt: new Date(clock.current.getTime()),
          updatedAt: new Date(clock.current.getTime()),
          items: nestedItems.map((item) => ({
            id: crypto.randomUUID(),
            itemType: item.itemType as "HOTEL" | "TRANSPORT",
            sandboxHotelId: (item.sandboxHotelId as string | null) ?? null,
            sandboxTransportId: (item.sandboxTransportId as string | null) ?? null,
            titleSnapshot: String(item.titleSnapshot),
            quantity: Number(item.quantity),
            unitPricePaise: Number(item.unitPricePaise),
            lineTotalPaise: Number(item.lineTotalPaise),
          })),
        };
        bookings.push(record);
        return structuredClone(record);
      },
      async updateMany({ where, data }) {
        const ids = (where.id as { in?: string[] } | undefined)?.in ?? [];
        const lte = (where.holdExpiresAt as { lte?: Date } | undefined)?.lte;
        let count = 0;
        for (const b of bookings) {
          if (
            ids.includes(b.id) &&
            (!where.userId || b.userId === where.userId) &&
            (!where.status || b.status === where.status) &&
            (!lte || (b.holdExpiresAt && b.holdExpiresAt.getTime() <= lte.getTime()))
          ) {
            b.status = data.status as "EXPIRED";
            b.updatedAt = (data.updatedAt as Date) ?? new Date(clock.current.getTime());
            count += 1;
          }
        }
        return { count };
      },
    },
    auditLog: {
      async create({ data }) {
        auditLogs.push(data);
        return data;
      },
    },
  };

  const prisma: BookingsDataClient = {
    ...txClient,
    async $transaction<T>(fn: (tx: BookingsTxClient) => Promise<T>): Promise<T> {
      return fn(txClient);
    },
  };

  return { prisma, bookings, auditLogs };
}

test("Booking Zod schemas validate selections, dates, IDs, and strip tampered client price fields", () => {
  const parsed = createBookingSchema.safeParse({
    hotelId: HOTEL_ACTIVE_ID,
    transportId: TRANSPORT_ACTIVE_ID,
    tripId: TRIP_A_ID,
    leadTravelerName: "Aarav Mehta",
    nights: 3,
    travelersCount: 2,
    roundTrip: true,
    // Client-supplied price fields must be stripped cleanly
    totalPaise: 100,
    staySubtotalPaise: 1,
    simulatedTaxPaise: 0,
  });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal("totalPaise" in parsed.data, false);
    assert.equal("staySubtotalPaise" in parsed.data, false);
  }

  // Must require at least hotelId or transportId
  const emptySelection = createBookingSchema.safeParse({
    leadTravelerName: "Aarav Mehta",
    nights: 3,
    travelersCount: 2,
  });
  assert.equal(emptySelection.success, false);

  assert.equal(bookingIdParamsSchema.safeParse({ bookingId: "bad-id" }).success, false);
  assert.equal(idempotencyKeySchema.safeParse("short").success, false);
  assert.equal(idempotencyKeySchema.safeParse("checkout_hold_0001").success, true);
});

test("HTTP /api/v1/bookings enforces BFF integrity and authentication boundaries", async () => {
  const prevSecret = process.env.BFF_SHARED_SECRET;
  const prevDbUrl = process.env.DATABASE_URL;
  const prevNodeEnv = process.env.NODE_ENV;

  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = "";
  process.env.BFF_SHARED_SECRET = TEST_BFF_SECRET;

  const { env } = await import("../src/config/env.js");
  const { resetInMemoryStateForTests } = await import("../src/shared/stateStore.js");
  resetInMemoryStateForTests();
  const signingSecret = env.bffSharedSecret ?? TEST_BFF_SECRET;
  const { createApp } = await import("../src/app.js");

  const app = createApp();
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // Unsigned request rejected with 401 BFF_INTEGRITY_MISSING
    const unsigned = await fetch(`${baseUrl}/api/v1/bookings`);
    assert.equal(unsigned.status, 401);

    const sign = (method: string, path: string, body = "") => {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const nonce = crypto.randomUUID();
      const bodySha256 = sha256Hex(body);
      const signature = computeBffSignature(signingSecret, {
        timestamp,
        nonce,
        method,
        path,
        bodySha256,
      });
      return {
        "Content-Type": "application/json",
        "X-BFF-Timestamp": timestamp,
        "X-BFF-Nonce": nonce,
        "X-BFF-Body-SHA256": bodySha256,
        "X-BFF-Signature": signature,
      };
    };

    // Signed GET without session rejected with 401 UNAUTHENTICATED
    const unauthGet = await fetch(`${baseUrl}/api/v1/bookings`, {
      headers: sign("GET", "/api/v1/bookings"),
    });
    assert.equal(unauthGet.status, 401);
    const unauthJson = (await unauthGet.json()) as { error: { code: string } };
    assert.equal(unauthJson.error.code, "UNAUTHENTICATED");

    // Signed POST without session rejected with 401 UNAUTHENTICATED
    const postBody = JSON.stringify({
      hotelId: HOTEL_ACTIVE_ID,
      leadTravelerName: "Aarav Mehta",
      nights: 2,
      travelersCount: 2,
    });
    const unauthPost = await fetch(`${baseUrl}/api/v1/bookings`, {
      method: "POST",
      headers: {
        ...sign("POST", "/api/v1/bookings", postBody),
        "Idempotency-Key": "http-booking-key-001",
      },
      body: postBody,
    });
    assert.equal(unauthPost.status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDbUrl;
    if (prevSecret === undefined) delete process.env.BFF_SHARED_SECRET;
    else process.env.BFF_SHARED_SECRET = prevSecret;
  }
});

test("Booking engine recalculates integer paise server-side, deduplicates Idempotency-Key, expires HELD holds lazily, and isolates users", async () => {
  const {
    calculateSimulatedTaxPaise,
    createHeldBooking,
    getOwnedBookingById,
    listOwnedBookings,
  } = await import("../src/modules/bookings/bookings.service.js");
  const { SHOWCASE_FIXTURE_USER_ID } = await import("../src/shared/ownership.js");

  const clock = { current: new Date("2027-01-10T10:00:00.000Z") };
  const { prisma, bookings, auditLogs } = createInMemoryBookingsDb(clock);
  const authA = makeAuth(USER_A_ID);
  const authB = makeAuth(USER_B_ID);

  // 1. Server-side price recalculation + combined hotel & transport hold inside single transaction
  const rawInput = createBookingSchema.parse({
    hotelId: HOTEL_ACTIVE_ID,
    transportId: TRANSPORT_ACTIVE_ID,
    tripId: TRIP_A_ID,
    leadTravelerName: "Aarav Mehta",
    nights: 3,
    travelersCount: 2,
    rooms: 1,
    roundTrip: true,
    totalPaise: 100, // ignored
  });

  const created = await createHeldBooking(authA, rawInput, "idem-key-userA-001", {
    prisma,
    now: () => clock.current,
  });

  // Expected: stay = 3 * 1 * 450_000 = 1_350_000; transport = 2 * (520_000 * 2) = 2_080_000
  const expectedStay = 1_350_000;
  const expectedTransport = 2_080_000;
  const expectedTax = calculateSimulatedTaxPaise(expectedStay, expectedTransport);
  const expectedTotal = expectedStay + expectedTransport + expectedTax;

  assert.equal(created.replayed, false);
  assert.equal(created.booking.status, "HELD");
  assert.match(created.booking.bookingRef, /^RF-[A-Z2-9]{6}$/);
  assert.equal(created.booking.staySubtotalPaise, expectedStay);
  assert.equal(created.booking.transportSubtotalPaise, expectedTransport);
  assert.equal(created.booking.simulatedTaxPaise, expectedTax);
  assert.equal(created.booking.totalPaise, expectedTotal);
  assert.equal(created.booking.items.length, 2);
  for (const item of created.booking.items) {
    assert.equal(item.lineTotalPaise, item.quantity * item.unitPricePaise);
  }
  assert.equal(
    created.booking.holdExpiresAt,
    new Date("2027-01-10T10:15:00.000Z").toISOString()
  );
  assert.equal(created.expiresInSeconds, 900);
  assert.equal(auditLogs.length, 1);

  // 2. Idempotency-Key deduplication returns existing booking without double-creating
  const replayed = await createHeldBooking(authA, rawInput, "idem-key-userA-001", {
    prisma,
    now: () => clock.current,
  });
  assert.equal(replayed.replayed, true);
  assert.equal(replayed.booking.id, created.booking.id);
  assert.equal(replayed.booking.bookingRef, created.booking.bookingRef);
  assert.equal(bookings.length, 1);

  // 3. Cross-user isolation: User B cannot read User A's booking or attach User A's trip
  await assert.rejects(
    () =>
      getOwnedBookingById(authB, created.booking.id, {
        prisma,
        now: () => clock.current,
      }),
    (err: unknown) => (err as { code?: string }).code === "BOOKING_NOT_FOUND"
  );
  const userBListBefore = await listOwnedBookings(authB, {
    prisma,
    now: () => clock.current,
  });
  assert.equal(userBListBefore.bookings.length, 0);

  await assert.rejects(
    () =>
      createHeldBooking(
        authB,
        {
          hotelId: HOTEL_ACTIVE_ID,
          tripId: TRIP_A_ID,
          leadTravelerName: "Riya Verma",
          nights: 2,
          travelersCount: 1,
          roundTrip: true,
        },
        "idem-key-userB-trip-idor",
        { prisma, now: () => clock.current }
      ),
    (err: unknown) => (err as { code?: string }).code === "TRIP_NOT_FOUND"
  );

  // User B using identical Idempotency-Key creates their own isolated booking
  const userBBooking = await createHeldBooking(
    authB,
    {
      hotelId: HOTEL_ACTIVE_ID,
      leadTravelerName: "Riya Verma",
      nights: 2,
      travelersCount: 1,
      roundTrip: false,
    },
    "idem-key-userA-001",
    { prisma, now: () => clock.current }
  );
  assert.equal(userBBooking.replayed, false);
  assert.notEqual(userBBooking.booking.id, created.booking.id);
  assert.equal(bookings.length, 2);

  // Inactive hotel is rejected
  await assert.rejects(
    () =>
      createHeldBooking(
        authA,
        {
          hotelId: HOTEL_INACTIVE_ID,
          leadTravelerName: "Aarav Mehta",
          nights: 2,
          travelersCount: 2,
          roundTrip: true,
        },
        "idem-key-inactive-hotel",
        { prisma, now: () => clock.current }
      ),
    (err: unknown) => (err as { code?: string }).code === "HOTEL_NOT_FOUND"
  );

  // Showcase fixture actor is strictly blocked
  await assert.rejects(() =>
    listOwnedBookings(makeAuth(SHOWCASE_FIXTURE_USER_ID), {
      prisma,
      now: () => clock.current,
    })
  );

  // 4. Lazy HELD -> EXPIRED transition after 15 minutes
  clock.current = new Date("2027-01-10T10:15:01.000Z");
  const expiredFetched = await getOwnedBookingById(authA, created.booking.id, {
    prisma,
    now: () => clock.current,
  });
  assert.equal(expiredFetched.status, "EXPIRED");

  const listedAfterExpiry = await listOwnedBookings(authA, {
    prisma,
    now: () => clock.current,
  });
  assert.equal(listedAfterExpiry.bookings[0]?.status, "EXPIRED");

  // Replaying an idempotent call after expiry reflects EXPIRED status honestly
  const replayExpired = await createHeldBooking(authA, rawInput, "idem-key-userA-001", {
    prisma,
    now: () => clock.current,
  });
  assert.equal(replayExpired.replayed, true);
  assert.equal(replayExpired.booking.status, "EXPIRED");
  assert.equal(replayExpired.expiresInSeconds, null);
});
