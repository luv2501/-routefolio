import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import type { AuthContext } from "../src/middlewares/auth.js";
import { errorHandler } from "../src/middlewares/errorHandler.js";
import {
  adminBookingsQuerySchema,
  adminInventoryPatchParamsSchema,
  adminUpdateInventorySchema,
} from "../src/modules/admin/admin.schema.js";
import type {
  AdminDataClient,
  AdminTxClient,
} from "../src/modules/admin/admin.service.js";
import { computeBffSignature, sha256Hex } from "../src/shared/hmac.js";

const TEST_BFF_SECRET = "test-admin-bff-secret-min-32-chars-01";
const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";
const DEMO_ID = "33333333-3333-4333-8333-333333333333";
const HOTEL_ID = "44444444-4444-4444-8444-444444444444";
const TRANSPORT_ID = "55555555-5555-4555-8555-555555555555";
const BOOKING_ID = "66666666-6666-4666-8666-666666666666";

function createInMemoryAdminDb() {
  const users = [
    {
      id: ADMIN_ID,
      email: "admin@routefolio.in",
      displayName: "Platform Admin",
      role: "ADMIN",
      isDemo: false,
      isActive: true,
    },
    {
      id: USER_ID,
      email: "traveler@example.com",
      displayName: "Regular User",
      role: "USER",
      isDemo: false,
      isActive: true,
    },
    {
      id: DEMO_ID,
      email: null,
      displayName: "Demo Visitor",
      role: "DEMO_USER",
      isDemo: true,
      isActive: true,
    },
  ];

  const hotels = [
    {
      id: HOTEL_ID,
      code: "HTL-MNR-001",
      name: "Munnar Mist Estate",
      tier: "BALANCED",
      locality: "Chithirapuram",
      pricePerNightPaise: 420_000,
      isActive: true,
      isSandbox: true,
      destination: { slug: "munnar", name: "Munnar", state: "Kerala" },
      updatedAt: new Date("2027-01-01T10:00:00.000Z"),
    },
  ];

  const transports = [
    {
      id: TRANSPORT_ID,
      code: "6E-501",
      mode: "FLIGHT",
      carrierName: "IndiGo Sandbox",
      originCity: "Bengaluru",
      arrivalCity: "Kochi",
      departureTime: "08:15",
      durationMins: 70,
      pricePerPersonPaise: 380_000,
      isActive: true,
      isSandbox: true,
      destination: { slug: "munnar", name: "Munnar", state: "Kerala" },
      updatedAt: new Date("2027-01-01T10:00:00.000Z"),
    },
  ];

  const bookings = [
    {
      id: BOOKING_ID,
      userId: USER_ID,
      bookingRef: "RF-ADM001",
      status: "CONFIRMED",
      staySubtotalPaise: 840_000,
      transportSubtotalPaise: 760_000,
      simulatedTaxPaise: 138_800,
      totalPaise: 1_738_800,
      leadTravelerName: "Regular User",
      holdExpiresAt: null,
      createdAt: new Date("2027-01-02T10:00:00.000Z"),
      updatedAt: new Date("2027-01-02T10:05:00.000Z"),
      user: users[1]!,
      items: [{ id: "item-1" }, { id: "item-2" }],
      paymentOrders: [
        {
          id: "order-1",
          orderRef: "PAY-ADM001",
          amountPaise: 1_738_800,
          status: "SUCCEEDED",
        },
      ],
    },
  ];

  const auditLogs: Array<Record<string, unknown>> = [
    {
      id: crypto.randomUUID(),
      actorUserId: USER_ID,
      actorIsDemo: false,
      action: "BOOKING_CONFIRMED",
      resourceType: "BOOKING",
      resourceId: BOOKING_ID,
      metadata: { bookingRef: "RF-ADM001" },
      createdAt: new Date("2027-01-02T10:05:00.000Z"),
      actorUser: users[1]!,
    },
  ];

  const tx: AdminTxClient = {
    user: {
      async count(args) {
        if (!args?.where) return users.length;
        return users.filter((u) => {
          if (args.where?.isActive !== undefined && u.isActive !== args.where.isActive)
            return false;
          if (args.where?.isDemo !== undefined && u.isDemo !== args.where.isDemo)
            return false;
          return true;
        }).length;
      },
    },
    trip: {
      async count() {
        return 2;
      },
    },
    booking: {
      async count(args) {
        if (!args?.where) return bookings.length;
        return bookings.filter((b) => {
          if (args.where?.status && b.status !== args.where.status) return false;
          return true;
        }).length;
      },
      async findMany(args) {
        const where = (args.where ?? {}) as Record<string, unknown>;
        return bookings
          .filter((b) => !where.status || b.status === where.status)
          .map((b) => structuredClone(b));
      },
      async findFirst(args) {
        const where = (args.where ?? {}) as Record<string, unknown>;
        const match = bookings.find((b) => !where.id || b.id === where.id);
        return match ? structuredClone(match) : null;
      },
      async update(args) {
        const where = args.where as { id: string };
        const data = args.data as Record<string, unknown>;
        const target = bookings.find((b) => b.id === where.id)!;
        target.status = String(data.status);
        target.updatedAt = (data.updatedAt as Date) ?? new Date();
        return structuredClone(target);
      },
    },
    paymentOrder: {
      async aggregate() {
        const sum = bookings
          .flatMap((b) => b.paymentOrders)
          .filter((o) => o.status === "SUCCEEDED")
          .reduce((acc, o) => acc + o.amountPaise, 0);
        return { _sum: { amountPaise: sum } };
      },
      async updateMany() {
        return { count: 0 };
      },
    },
    paymentEvent: {
      async create() {
        return {};
      },
    },
    sandboxHotel: {
      async count(args) {
        if (!args?.where) return hotels.length;
        return hotels.filter(
          (h) => args.where?.isActive === undefined || h.isActive === args.where.isActive
        ).length;
      },
      async findMany(args) {
        const where = (args.where ?? {}) as Record<string, unknown>;
        return hotels
          .filter((h) => where.isActive === undefined || h.isActive === where.isActive)
          .map((h) => structuredClone(h));
      },
      async findUnique(args) {
        const where = args.where as { id: string };
        const h = hotels.find((item) => item.id === where.id);
        return h ? structuredClone(h) : null;
      },
      async update(args) {
        const where = args.where as { id: string };
        const data = args.data as Record<string, unknown>;
        const h = hotels.find((item) => item.id === where.id)!;
        if (data.isActive !== undefined) h.isActive = Boolean(data.isActive);
        if (data.pricePerNightPaise !== undefined) {
          h.pricePerNightPaise = Number(data.pricePerNightPaise);
        }
        h.updatedAt = (data.updatedAt as Date) ?? new Date();
        return structuredClone(h);
      },
    },
    sandboxTransport: {
      async count(args) {
        if (!args?.where) return transports.length;
        return transports.filter(
          (t) => args.where?.isActive === undefined || t.isActive === args.where.isActive
        ).length;
      },
      async findMany(args) {
        const where = (args.where ?? {}) as Record<string, unknown>;
        return transports
          .filter((t) => where.isActive === undefined || t.isActive === where.isActive)
          .map((t) => structuredClone(t));
      },
      async findUnique(args) {
        const where = args.where as { id: string };
        const t = transports.find((item) => item.id === where.id);
        return t ? structuredClone(t) : null;
      },
      async update(args) {
        const where = args.where as { id: string };
        const data = args.data as Record<string, unknown>;
        const t = transports.find((item) => item.id === where.id)!;
        if (data.isActive !== undefined) t.isActive = Boolean(data.isActive);
        if (data.pricePerPersonPaise !== undefined) {
          t.pricePerPersonPaise = Number(data.pricePerPersonPaise);
        }
        t.updatedAt = (data.updatedAt as Date) ?? new Date();
        return structuredClone(t);
      },
    },
    auditLog: {
      async count(args) {
        const where = (args?.where ?? {}) as Record<string, unknown>;
        return auditLogs.filter((l) => {
          if (where.action && l.action !== where.action) return false;
          if (where.resourceType && l.resourceType !== where.resourceType) return false;
          if (where.actorUserId && l.actorUserId !== where.actorUserId) return false;
          return true;
        }).length;
      },
      async findMany(args) {
        const where = (args.where ?? {}) as Record<string, unknown>;
        return auditLogs
          .filter((l) => {
            if (where.action && l.action !== where.action) return false;
            if (where.resourceType && l.resourceType !== where.resourceType) return false;
            if (where.actorUserId && l.actorUserId !== where.actorUserId) return false;
            return true;
          })
          .slice()
          .reverse()
          .map((l) => structuredClone(l));
      },
      async create({ data }) {
        const actor = users.find((u) => u.id === data.actorUserId) ?? null;
        const row = {
          id: crypto.randomUUID(),
          ...structuredClone(data),
          createdAt: new Date("2027-01-03T12:00:00.000Z"),
          actorUser: actor,
        };
        auditLogs.push(row);
        return structuredClone(row);
      },
    },
  };

  const prisma: AdminDataClient = {
    ...tx,
    async $transaction(fn) {
      return fn(tx);
    },
  };

  return { prisma, hotels, transports, bookings, auditLogs };
}

test("Admin Zod schemas normalize inventory types and enforce integer paise", () => {
  assert.equal(adminBookingsQuerySchema.safeParse({ status: "CONFIRMED" }).success, true);
  assert.deepEqual(
    adminInventoryPatchParamsSchema.parse({ type: "hotels", id: HOTEL_ID }),
    { type: "hotel", id: HOTEL_ID }
  );
  assert.equal(
    adminUpdateInventorySchema.safeParse({ isActive: false, pricePerNightPaise: 450_000 })
      .success,
    true
  );
  assert.equal(adminUpdateInventorySchema.safeParse({}).success, false);
  assert.equal(
    adminUpdateInventorySchema.safeParse({ pricePerNightPaise: 99.5 }).success,
    false
  );
});

test("HTTP /api/v1/admin/* enforces 403 for USER/DEMO_USER, grants 200 to ADMIN, updates inventory/bookings, and persists audit logs", async () => {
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
  const { createAdminRouter } = await import("../src/modules/admin/admin.routes.js");

  const db = createInMemoryAdminDb();
  let currentAuth: AuthContext | undefined;

  const app = express();
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    })
  );
  app.use((req, _res, next) => {
    req.auth = currentAuth;
    next();
  });
  app.use("/api/v1/admin", createAdminRouter({ prisma: db.prisma }));
  app.use(errorHandler);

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

    // 1. Regular USER receives 403 FORBIDDEN across admin endpoints
    currentAuth = {
      sessionId: "sess-user",
      userId: USER_ID,
      role: "USER",
      isDemo: false,
      displayName: "Regular User",
      email: "traveler@example.com",
      demoExpiresAt: null,
      sessionExpiresAt: new Date(Date.now() + 86_400_000),
    };
    const userOverview = await fetch(`${baseUrl}/api/v1/admin/overview`, {
      headers: sign("GET", "/api/v1/admin/overview"),
    });
    assert.equal(userOverview.status, 403);

    // 2. DEMO_USER receives 403 DEMO_ACCESS_FORBIDDEN
    currentAuth = {
      sessionId: "sess-demo",
      userId: DEMO_ID,
      role: "DEMO_USER",
      isDemo: true,
      displayName: "Demo Visitor",
      email: null,
      demoExpiresAt: new Date(Date.now() + 86_400_000),
      sessionExpiresAt: new Date(Date.now() + 86_400_000),
    };
    const demoBookings = await fetch(`${baseUrl}/api/v1/admin/bookings`, {
      headers: sign("GET", "/api/v1/admin/bookings"),
    });
    assert.equal(demoBookings.status, 403);

    // 3. ADMIN receives 200 overview
    currentAuth = {
      sessionId: "sess-admin",
      userId: ADMIN_ID,
      role: "ADMIN",
      isDemo: false,
      displayName: "Platform Admin",
      email: "admin@routefolio.in",
      demoExpiresAt: null,
      sessionExpiresAt: new Date(Date.now() + 86_400_000),
    };
    const adminOverview = await fetch(`${baseUrl}/api/v1/admin/overview`, {
      headers: sign("GET", "/api/v1/admin/overview"),
    });
    assert.equal(adminOverview.status, 200);
    const overviewJson = (await adminOverview.json()) as {
      metrics: {
        usersTotal: number;
        succeededPaymentVolumePaise: number;
        bookingsByStatus: { CONFIRMED: number };
      };
    };
    assert.equal(overviewJson.metrics.usersTotal, 3);
    assert.equal(overviewJson.metrics.bookingsByStatus.CONFIRMED, 1);
    assert.equal(overviewJson.metrics.succeededPaymentVolumePaise, 1_738_800);

    // 4. ADMIN updates hotel active toggle & integer-paise rate -> persists audit log
    const patchHotelPath = `/api/v1/admin/inventory/hotel/${HOTEL_ID}`;
    const patchHotelBody = JSON.stringify({
      isActive: false,
      pricePerNightPaise: 485_000,
    });
    const patchHotelRes = await fetch(`${baseUrl}${patchHotelPath}`, {
      method: "PATCH",
      headers: sign("PATCH", patchHotelPath, patchHotelBody),
      body: patchHotelBody,
    });
    assert.equal(patchHotelRes.status, 200);
    assert.equal(db.hotels[0]!.isActive, false);
    assert.equal(db.hotels[0]!.pricePerNightPaise, 485_000);

    // 5. ADMIN updates transport baseFarePaise -> persists audit log
    const patchTransportPath = `/api/v1/admin/inventory/transport/${TRANSPORT_ID}`;
    const patchTransportBody = JSON.stringify({ baseFarePaise: 410_000 });
    const patchTransportRes = await fetch(`${baseUrl}${patchTransportPath}`, {
      method: "PATCH",
      headers: sign("PATCH", patchTransportPath, patchTransportBody),
      body: patchTransportBody,
    });
    assert.equal(patchTransportRes.status, 200);
    assert.equal(db.transports[0]!.pricePerPersonPaise, 410_000);

    // 6. ADMIN cancels confirmed booking -> updates status, logs simulated refund & audit entry
    const cancelPath = `/api/v1/admin/bookings/${BOOKING_ID}/status`;
    const cancelBody = JSON.stringify({
      status: "CANCELLED",
      reason: "Sandbox inventory test",
    });
    const cancelRes = await fetch(`${baseUrl}${cancelPath}`, {
      method: "POST",
      headers: sign("POST", cancelPath, cancelBody),
      body: cancelBody,
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(db.bookings[0]!.status, "CANCELLED");

    // 7. ADMIN reads audit logs feed filtering ADMIN_INVENTORY_UPDATED
    const auditPath = "/api/v1/admin/audit-logs?action=ADMIN_INVENTORY_UPDATED";
    const auditRes = await fetch(`${baseUrl}${auditPath}`, {
      headers: sign("GET", auditPath),
    });
    assert.equal(auditRes.status, 200);
    const auditJson = (await auditRes.json()) as {
      logs: Array<{ action: string; resourceId: string; actorRole: string | null }>;
    };
    assert.equal(auditJson.logs.length, 2);
    assert.equal(auditJson.logs[0]!.actorRole, "ADMIN");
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
