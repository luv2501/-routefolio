import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import type { AuthContext } from "../src/middlewares/auth.js";
import type {
  BookingsDataClient,
  BookingsTxClient,
} from "../src/modules/bookings/bookings.service.js";
import {
  createPaymentOrderSchema,
  paymentOrderIdParamsSchema,
  simulatePaymentSchema,
} from "../src/modules/payments/payments.schema.js";
import type {
  PaymentsDataClient,
  PaymentsTxClient,
} from "../src/modules/payments/payments.service.js";
import { computeBffSignature, sha256Hex } from "../src/shared/hmac.js";

const TEST_BFF_SECRET = "test-payments-bff-secret-min-32-chars-01";
const USER_A_ID = "11111111-1111-4111-8111-111111111111";
const USER_B_ID = "22222222-2222-4222-8222-222222222222";
const HOTEL_ID = "44444444-4444-4444-8444-444444444444";

function makeAuth(userId: string): AuthContext {
  return {
    sessionId: crypto.randomUUID(),
    userId,
    role: "USER",
    isDemo: false,
    displayName: "Verified Traveler",
    email: "traveler@example.com",
    demoExpiresAt: null,
    sessionExpiresAt: new Date(Date.now() + 86_400_000),
  };
}

function createSharedSandboxDb(clock: { current: Date }) {
  const hotels = [
    {
      id: HOTEL_ID,
      code: "HTL-JAI-001",
      name: "Amer Courtyard Stay",
      pricePerNightPaise: 500_000,
      isActive: true,
      isSandbox: true,
      destination: { id: "dest-jaipur", name: "Jaipur" },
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

  const paymentOrders: Array<{
    id: string;
    bookingId: string;
    orderRef: string;
    amountPaise: number;
    status: "INITIATED" | "PENDING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
    mockMethod: string;
    hmacSignature: string;
    createdAt: Date;
    updatedAt: Date;
  }> = [];

  const paymentEvents: Array<{
    id: string;
    paymentOrderId: string;
    eventId: string;
    eventType: string;
    payload: unknown;
    processedAt: Date;
  }> = [];

  const auditLogs: Array<{
    action: string;
    resourceType: string;
    resourceId: string;
    actorUserId?: string;
    metadata?: Record<string, unknown>;
  }> = [];

  const hydrateOrder = (order: (typeof paymentOrders)[number], withBooking = false) => ({
    ...structuredClone(order),
    events: paymentEvents
      .filter((e) => e.paymentOrderId === order.id)
      .sort((a, b) => a.processedAt.getTime() - b.processedAt.getTime())
      .map((e) => structuredClone(e)),
    ...(withBooking
      ? {
          booking: structuredClone(bookings.find((b) => b.id === order.bookingId)),
        }
      : {}),
  });

  const tx: BookingsTxClient & PaymentsTxClient = {
    trip: {
      async findFirst() {
        return null;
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
      async findFirst() {
        return null;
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
        if (!match) return null;
        return {
          ...structuredClone(match),
          paymentOrders: paymentOrders
            .filter((o) => o.bookingId === match.id)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .map((o) => structuredClone(o)),
        };
      },
      async findMany({ where }) {
        return bookings
          .filter((b) => !where.userId || b.userId === where.userId)
          .map((b) => ({
            ...structuredClone(b),
            paymentOrders: paymentOrders
              .filter((o) => o.bookingId === b.id)
              .map((o) => structuredClone(o)),
          }));
      },
      async create({ data }) {
        const bookingId = crypto.randomUUID();
        const nestedItems =
          (data.items as { create?: Array<Record<string, unknown>> } | undefined)
            ?.create ?? [];
        const rec = {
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
          items: nestedItems.map((i) => ({
            id: crypto.randomUUID(),
            itemType: i.itemType as "HOTEL" | "TRANSPORT",
            sandboxHotelId: (i.sandboxHotelId as string | null) ?? null,
            sandboxTransportId: (i.sandboxTransportId as string | null) ?? null,
            titleSnapshot: String(i.titleSnapshot),
            quantity: Number(i.quantity),
            unitPricePaise: Number(i.unitPricePaise),
            lineTotalPaise: Number(i.lineTotalPaise),
          })),
        };
        bookings.push(rec);
        return { ...structuredClone(rec), paymentOrders: [] };
      },
      async updateMany({ where, data }) {
        const ids = (where.id as { in?: string[] } | undefined)?.in;
        const singleId = typeof where.id === "string" ? where.id : null;
        const statuses =
          typeof where.status === "string"
            ? [where.status]
            : ((where.status as { in?: string[] } | undefined)?.in ?? null);
        const lte = (where.holdExpiresAt as { lte?: Date } | undefined)?.lte;
        let count = 0;

        for (const b of bookings) {
          if (ids && !ids.includes(b.id)) continue;
          if (singleId && b.id !== singleId) continue;
          if (where.userId && b.userId !== where.userId) continue;
          if (statuses && !statuses.includes(b.status)) continue;
          if (lte && (!b.holdExpiresAt || b.holdExpiresAt.getTime() > lte.getTime()))
            continue;
          if (
            Array.isArray(where.OR) &&
            b.holdExpiresAt !== null &&
            b.holdExpiresAt.getTime() <= clock.current.getTime()
          ) {
            continue;
          }

          b.status = data.status as typeof b.status;
          b.updatedAt = (data.updatedAt as Date) ?? new Date(clock.current.getTime());
          count += 1;
        }
        return { count };
      },
    },
    paymentOrder: {
      async findFirst({ where, include }) {
        const bookingScope = where.booking as { userId?: string } | undefined;
        const allowedStatuses =
          typeof where.status === "string"
            ? [where.status]
            : ((where.status as { in?: string[] } | undefined)?.in ?? null);
        const matches = paymentOrders
          .filter((o) => {
            if (where.id && o.id !== where.id) return false;
            if (where.bookingId && o.bookingId !== where.bookingId) return false;
            if (where.orderRef && o.orderRef !== where.orderRef) return false;
            if (where.amountPaise !== undefined && o.amountPaise !== where.amountPaise) {
              return false;
            }
            if (allowedStatuses && !allowedStatuses.includes(o.status)) return false;
            if (bookingScope?.userId) {
              const b = bookings.find((bk) => bk.id === o.bookingId);
              if (!b || b.userId !== bookingScope.userId) return false;
            }
            return true;
          })
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

        const match = matches[0];
        if (!match) return null;
        return hydrateOrder(match, Boolean(include?.booking));
      },
      async findMany({ where }) {
        return paymentOrders
          .filter((o) => !where.bookingId || o.bookingId === where.bookingId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((o) => structuredClone(o));
      },
      async create({ data }) {
        const orderId = crypto.randomUUID();
        const rec = {
          id: orderId,
          bookingId: String(data.bookingId),
          orderRef: String(data.orderRef),
          amountPaise: Number(data.amountPaise),
          status: data.status as "PENDING",
          mockMethod: String(data.mockMethod),
          hmacSignature: String(data.hmacSignature),
          createdAt: new Date(clock.current.getTime()),
          updatedAt: new Date(clock.current.getTime()),
        };
        paymentOrders.push(rec);
        const nestedEvents =
          (data.events as { create?: Array<Record<string, unknown>> } | undefined)
            ?.create ?? [];
        for (const ev of nestedEvents) {
          paymentEvents.push({
            id: crypto.randomUUID(),
            paymentOrderId: orderId,
            eventId: String(ev.eventId),
            eventType: String(ev.eventType),
            payload: ev.payload,
            processedAt: new Date(clock.current.getTime()),
          });
        }
        return hydrateOrder(rec, false);
      },
      async updateMany({ where, data }) {
        const ids = (where.id as { in?: string[] } | undefined)?.in;
        const singleId = typeof where.id === "string" ? where.id : null;
        const allowedStatuses =
          typeof where.status === "string"
            ? [where.status]
            : ((where.status as { in?: string[] } | undefined)?.in ?? null);
        let count = 0;

        for (const o of paymentOrders) {
          if (ids && !ids.includes(o.id)) continue;
          if (singleId && o.id !== singleId) continue;
          if (where.bookingId && o.bookingId !== where.bookingId) continue;
          if (allowedStatuses && !allowedStatuses.includes(o.status)) continue;
          o.status = data.status as typeof o.status;
          if (data.mockMethod) o.mockMethod = String(data.mockMethod);
          o.updatedAt = (data.updatedAt as Date) ?? new Date(clock.current.getTime());
          count += 1;
        }
        return { count };
      },
    },
    paymentEvent: {
      async create({ data }) {
        const ev = {
          id: crypto.randomUUID(),
          paymentOrderId: String(data.paymentOrderId),
          eventId: String(data.eventId),
          eventType: String(data.eventType),
          payload: data.payload,
          processedAt: new Date(clock.current.getTime()),
        };
        paymentEvents.push(ev);
        return structuredClone(ev);
      },
    },
    auditLog: {
      async create({ data }) {
        auditLogs.push(structuredClone(data) as (typeof auditLogs)[number]);
        return data;
      },
    },
  };

  const bookingsPrisma: BookingsDataClient = {
    ...tx,
    async $transaction(fn) {
      return fn(tx);
    },
  };
  const paymentsPrisma: PaymentsDataClient = {
    ...tx,
    async $transaction(fn) {
      return fn(tx);
    },
  };

  return {
    bookingsPrisma,
    paymentsPrisma,
    bookings,
    paymentOrders,
    paymentEvents,
    auditLogs,
  };
}

test("Payment Zod schemas enforce mock methods and reject real card/UPI identifiers", () => {
  assert.equal(
    createPaymentOrderSchema.safeParse({
      bookingId: HOTEL_ID,
      mockMethod: "SIM_UPI",
    }).success,
    true
  );

  // Strict schema blocks unexpected card fields
  assert.equal(
    createPaymentOrderSchema.safeParse({
      bookingId: HOTEL_ID,
      mockMethod: "SIM_CARD",
      cardNumber: "4111111111111111",
    }).success,
    false
  );

  // Simulation reason rejects real card digits or UPI VPA handles
  assert.equal(
    simulatePaymentSchema.safeParse({
      outcome: "FAILED",
      reason: "Test with card 4111111111111111",
    }).success,
    false
  );
  assert.equal(
    simulatePaymentSchema.safeParse({
      outcome: "FAILED",
      reason: "user@okaxis declined",
    }).success,
    false
  );
  assert.equal(
    simulatePaymentSchema.safeParse({
      outcome: "SUCCEEDED",
      mockMethod: "SIM_UPI",
      reason: "Simulated UPI confirmation",
    }).success,
    true
  );

  assert.equal(
    paymentOrderIdParamsSchema.safeParse({ orderId: "invalid" }).success,
    false
  );
});

test("HTTP /api/v1/payments and cancel routes enforce BFF integrity and auth boundaries", async () => {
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

    const unsignedOrder = await fetch(`${baseUrl}/api/v1/payments/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bookingId: HOTEL_ID }),
    });
    assert.equal(unsignedOrder.status, 401);

    const orderBody = JSON.stringify({ bookingId: HOTEL_ID, mockMethod: "SIM_UPI" });
    const unauthOrder = await fetch(`${baseUrl}/api/v1/payments/orders`, {
      method: "POST",
      headers: sign("POST", "/api/v1/payments/orders", orderBody),
      body: orderBody,
    });
    assert.equal(unauthOrder.status, 401);
    assert.equal(
      ((await unauthOrder.json()) as { error: { code: string } }).error.code,
      "UNAUTHENTICATED"
    );

    const cancelRes = await fetch(`${baseUrl}/api/v1/bookings/${HOTEL_ID}/cancel`, {
      method: "POST",
      headers: sign("POST", `/api/v1/bookings/${HOTEL_ID}/cancel`, "{}"),
      body: "{}",
    });
    assert.equal(cancelRes.status, 401);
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

test("Payment simulator handles order creation, FAILED -> SUCCEEDED retry, expiry rejection, cancellation refund, and ownership isolation", async () => {
  const { cancelOwnedBooking, createHeldBooking, getOwnedBookingById } =
    await import("../src/modules/bookings/bookings.service.js");
  const { createPaymentOrder, simulatePaymentOutcome } =
    await import("../src/modules/payments/payments.service.js");

  const clock = { current: new Date("2027-02-10T10:00:00.000Z") };
  const { bookingsPrisma, paymentsPrisma, paymentOrders, paymentEvents, auditLogs } =
    createSharedSandboxDb(clock);
  const authA = makeAuth(USER_A_ID);
  const authB = makeAuth(USER_B_ID);

  // Create a HELD booking for User A
  const hold = await createHeldBooking(
    authA,
    {
      hotelId: HOTEL_ID,
      leadTravelerName: "Kavya Nair",
      nights: 2,
      travelersCount: 2,
      roundTrip: true,
    },
    "pay-test-hold-001",
    { prisma: bookingsPrisma, now: () => clock.current }
  );

  // 1. Cross-user isolation: User B cannot create a payment order for User A's booking
  await assert.rejects(
    () =>
      createPaymentOrder(
        authB,
        { bookingId: hold.booking.id, mockMethod: "SIM_UPI" },
        {
          prisma: paymentsPrisma,
          now: () => clock.current,
          signingSecret: TEST_BFF_SECRET,
        }
      ),
    (err: unknown) => (err as { code?: string }).code === "BOOKING_NOT_FOUND"
  );

  // 2. Create payment order for HELD booking (PENDING + reused on duplicate call)
  const order1 = await createPaymentOrder(
    authA,
    { bookingId: hold.booking.id, mockMethod: "SIM_UPI" },
    { prisma: paymentsPrisma, now: () => clock.current, signingSecret: TEST_BFF_SECRET }
  );
  assert.equal(order1.reused, false);
  assert.equal(order1.paymentOrder.status, "PENDING");
  assert.match(order1.paymentOrder.orderRef, /^PAY-[A-Z2-9]{6}$/);
  assert.equal(order1.paymentOrder.amountPaise, hold.booking.totalPaise);
  assert.equal(order1.paymentOrder.events.length, 1);

  const order1Reused = await createPaymentOrder(
    authA,
    { bookingId: hold.booking.id, mockMethod: "SIM_CARD" },
    { prisma: paymentsPrisma, now: () => clock.current, signingSecret: TEST_BFF_SECRET }
  );
  assert.equal(order1Reused.reused, true);
  assert.equal(order1Reused.paymentOrder.id, order1.paymentOrder.id);

  // Cross-user isolation: User B cannot simulate User A's order or cancel User A's booking
  await assert.rejects(
    () =>
      simulatePaymentOutcome(
        authB,
        order1.paymentOrder.id,
        { outcome: "SUCCEEDED" },
        {
          prisma: paymentsPrisma,
          now: () => clock.current,
          signingSecret: TEST_BFF_SECRET,
        }
      ),
    (err: unknown) => (err as { code?: string }).code === "PAYMENT_ORDER_NOT_FOUND"
  );
  await assert.rejects(
    () =>
      cancelOwnedBooking(
        authB,
        hold.booking.id,
        { reason: "Unauthorized attempt" },
        { prisma: bookingsPrisma, now: () => clock.current }
      ),
    (err: unknown) => (err as { code?: string }).code === "BOOKING_NOT_FOUND"
  );

  // 3. Simulate FAILED payment -> booking remains HELD and retryable
  const failedAttempt = await simulatePaymentOutcome(
    authA,
    order1.paymentOrder.id,
    { outcome: "FAILED", reason: "Simulated bank timeout" },
    { prisma: paymentsPrisma, now: () => clock.current, signingSecret: TEST_BFF_SECRET }
  );
  assert.equal(failedAttempt.paymentOrder.status, "FAILED");
  assert.equal(failedAttempt.bookingStatus, "HELD");
  assert.equal(failedAttempt.retryable, true);

  // Create fresh retry order and simulate SUCCEEDED -> booking becomes CONFIRMED
  const order2 = await createPaymentOrder(
    authA,
    { bookingId: hold.booking.id, mockMethod: "SIM_CARD" },
    { prisma: paymentsPrisma, now: () => clock.current, signingSecret: TEST_BFF_SECRET }
  );
  assert.equal(order2.reused, false);
  assert.notEqual(order2.paymentOrder.id, order1.paymentOrder.id);

  const confirmedAttempt = await simulatePaymentOutcome(
    authA,
    order2.paymentOrder.id,
    { outcome: "SUCCEEDED", mockMethod: "SIM_CARD" },
    { prisma: paymentsPrisma, now: () => clock.current, signingSecret: TEST_BFF_SECRET }
  );
  assert.equal(confirmedAttempt.paymentOrder.status, "SUCCEEDED");
  assert.equal(confirmedAttempt.bookingStatus, "CONFIRMED");
  assert.equal(confirmedAttempt.retryable, false);
  assert.ok(
    auditLogs.some(
      (a) => a.action === "BOOKING_CONFIRMED" && a.resourceId === hold.booking.id
    )
  );
  assert.ok(
    auditLogs.some(
      (a) => a.action === "PAYMENT_SUCCEEDED" && a.resourceId === order2.paymentOrder.id
    )
  );

  // Reject duplicate confirmation on already SUCCEEDED order / CONFIRMED booking
  await assert.rejects(
    () =>
      simulatePaymentOutcome(
        authA,
        order2.paymentOrder.id,
        { outcome: "SUCCEEDED" },
        {
          prisma: paymentsPrisma,
          now: () => clock.current,
          signingSecret: TEST_BFF_SECRET,
        }
      ),
    (err: unknown) => (err as { code?: string }).code === "PAYMENT_ALREADY_SUCCEEDED"
  );

  // 4. Cancel CONFIRMED booking -> transitions to CANCELLED and records simulated refund + audit logs
  const cancelledConfirmed = await cancelOwnedBooking(
    authA,
    hold.booking.id,
    { reason: "Schedule changed" },
    { prisma: bookingsPrisma, now: () => clock.current }
  );
  assert.equal(cancelledConfirmed.booking.status, "CANCELLED");
  assert.equal(cancelledConfirmed.simulatedRefund.refunded, true);
  assert.equal(cancelledConfirmed.simulatedRefund.amountPaise, hold.booking.totalPaise);
  assert.equal(cancelledConfirmed.simulatedRefund.orderRef, order2.paymentOrder.orderRef);
  assert.ok(
    paymentEvents.some(
      (e) =>
        e.paymentOrderId === order2.paymentOrder.id &&
        e.eventType === "PAYMENT_REFUND_SIMULATED"
    )
  );
  assert.ok(
    auditLogs.some(
      (a) => a.action === "PAYMENT_REFUNDED" && a.resourceId === order2.paymentOrder.id
    )
  );
  assert.ok(
    auditLogs.some(
      (a) => a.action === "BOOKING_CANCELLED" && a.resourceId === hold.booking.id
    )
  );

  // Reject re-cancelling already CANCELLED booking
  await assert.rejects(
    () =>
      cancelOwnedBooking(
        authA,
        hold.booking.id,
        {},
        { prisma: bookingsPrisma, now: () => clock.current }
      ),
    (err: unknown) => (err as { code?: string }).code === "BOOKING_ALREADY_CANCELLED"
  );

  // 5. Reject payment simulation on an expired HELD booking
  const expiringHold = await createHeldBooking(
    authA,
    {
      hotelId: HOTEL_ID,
      leadTravelerName: "Kavya Nair",
      nights: 1,
      travelersCount: 1,
      roundTrip: true,
    },
    "pay-test-hold-expire-002",
    { prisma: bookingsPrisma, now: () => clock.current }
  );

  const pendingOrder = await createPaymentOrder(
    authA,
    { bookingId: expiringHold.booking.id, mockMethod: "SIM_NETBANKING" },
    { prisma: paymentsPrisma, now: () => clock.current, signingSecret: TEST_BFF_SECRET }
  );
  assert.equal(pendingOrder.paymentOrder.status, "PENDING");

  // Advance clock past 15-minute hold expiry
  clock.current = new Date("2027-02-10T10:15:05.000Z");

  await assert.rejects(
    () =>
      simulatePaymentOutcome(
        authA,
        pendingOrder.paymentOrder.id,
        { outcome: "SUCCEEDED" },
        {
          prisma: paymentsPrisma,
          now: () => clock.current,
          signingSecret: TEST_BFF_SECRET,
        }
      ),
    (err: unknown) => (err as { code?: string }).code === "BOOKING_EXPIRED"
  );

  const expiredRecord = await getOwnedBookingById(authA, expiringHold.booking.id, {
    prisma: bookingsPrisma,
    now: () => clock.current,
  });
  assert.equal(expiredRecord.status, "EXPIRED");
  assert.equal(
    paymentOrders.find((o) => o.id === pendingOrder.paymentOrder.id)?.status,
    "CANCELLED"
  );

  // Reject creating payment order or cancelling an EXPIRED booking
  await assert.rejects(
    () =>
      createPaymentOrder(
        authA,
        { bookingId: expiringHold.booking.id, mockMethod: "SIM_UPI" },
        {
          prisma: paymentsPrisma,
          now: () => clock.current,
          signingSecret: TEST_BFF_SECRET,
        }
      ),
    (err: unknown) => (err as { code?: string }).code === "BOOKING_EXPIRED"
  );
  await assert.rejects(
    () =>
      cancelOwnedBooking(
        authA,
        expiringHold.booking.id,
        {},
        { prisma: bookingsPrisma, now: () => clock.current }
      ),
    (err: unknown) => (err as { code?: string }).code === "BOOKING_EXPIRED"
  );
});
