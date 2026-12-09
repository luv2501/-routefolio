import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import {
  createTripSchema,
  shareTokenParamsSchema,
  tripIdParamsSchema,
  updateTripSchema,
} from "../src/modules/trips/trips.schema.js";
import { computeBffSignature, sha256Hex } from "../src/shared/hmac.js";

const TEST_BFF_SECRET = "test-trips-bff-secret-minimum-32-chars-001";

test("Trip Zod schemas enforce valid date bounds, title lengths, and UUID/share-token formats", () => {
  const validCreate = createTripSchema.safeParse({
    destinationSlug: "hampi",
    title: "Hampi Heritage Break",
    originCity: "Bengaluru",
    startDate: "2026-12-20",
    endDate: "2026-12-23",
    travelersCount: 2,
    days: [
      {
        dayNumber: 1,
        stops: [
          {
            timeSlot: "Afternoon",
            title: "Virupaksha Temple",
            notes: "Historic gopuram entrance.",
          },
        ],
      },
    ],
  });
  assert.equal(validCreate.success, true);

  const badDates = createTripSchema.safeParse({
    destinationSlug: "hampi",
    originCity: "Bengaluru",
    startDate: "2026-12-23",
    endDate: "2026-12-23",
    days: [{ dayNumber: 1, stops: [] }],
  });
  assert.equal(badDates.success, false);

  const validUpdate = updateTripSchema.safeParse({
    title: "Renamed Trip",
    travelersCount: 4,
  });
  assert.equal(validUpdate.success, true);

  assert.equal(tripIdParamsSchema.safeParse({ tripId: "not-uuid" }).success, false);
  assert.equal(shareTokenParamsSchema.safeParse({ shareToken: "bad!" }).success, false);
  assert.equal(
    shareTokenParamsSchema.safeParse({ shareToken: "validShareToken_0123456789" })
      .success,
    true
  );
});

test("HTTP /api/v1/trips enforces BFF integrity, auth session, and UUID validation", async () => {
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
    const unsigned = await fetch(`${baseUrl}/api/v1/trips`);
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

    // Signed without x-session-token rejected with 401 UNAUTHENTICATED
    const unauthTrips = await fetch(`${baseUrl}/api/v1/trips`, {
      headers: sign("GET", "/api/v1/trips"),
    });
    assert.equal(unauthTrips.status, 401);
    const unauthJson = (await unauthTrips.json()) as { error: { code: string } };
    assert.equal(unauthJson.error.code, "UNAUTHENTICATED");

    // Shared endpoint rejects malformed token before hitting DB
    const badShare = await fetch(`${baseUrl}/api/v1/shared/short`, {
      headers: sign("GET", "/api/v1/shared/short"),
    });
    assert.equal(badShare.status, 400);
    const badShareJson = (await badShare.json()) as { error: { code: string } };
    assert.equal(badShareJson.error.code, "VALIDATION_ERROR");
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
