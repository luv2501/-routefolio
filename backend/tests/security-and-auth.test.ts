import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import { errorHandler, notFoundHandler } from "../src/middlewares/errorHandler.js";
import { computeBffSignature, sha256Hex } from "../src/shared/hmac.js";

const TEST_BFF_SECRET = "test-bff-shared-secret-minimum-32-characters-long";

function buildSignedHeaders(params: {
  secret: string;
  method: string;
  path: string;
  body: string;
  timestamp?: string;
  nonce?: string;
}) {
  const timestamp = params.timestamp ?? String(Math.floor(Date.now() / 1000));
  const nonce = params.nonce ?? crypto.randomUUID();
  const bodySha256 = sha256Hex(params.body);
  const signature = computeBffSignature(params.secret, {
    timestamp,
    nonce,
    method: params.method,
    path: params.path,
    bodySha256,
  });

  return {
    "X-BFF-Timestamp": timestamp,
    "X-BFF-Nonce": nonce,
    "X-BFF-Body-SHA256": bodySha256,
    "X-BFF-Signature": signature,
  };
}

test("BFF integrity guard rejects missing headers, stale timestamps, tampered bodies, invalid signatures, and replayed nonces", async () => {
  const prevSecret = process.env.BFF_SHARED_SECRET;
  const prevDbUrl = process.env.DATABASE_URL;
  const prevNodeEnv = process.env.NODE_ENV;

  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = "";
  process.env.BFF_SHARED_SECRET = TEST_BFF_SECRET;

  const { bffIntegrityMiddleware } = await import("../src/middlewares/bffIntegrity.js");
  const { resetInMemoryStateForTests } = await import("../src/shared/stateStore.js");
  resetInMemoryStateForTests();

  const app = express();
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    })
  );
  app.post("/api/v1/protected", bffIntegrityMiddleware, (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.use(notFoundHandler);
  app.use(errorHandler);

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Missing headers
    const rMissing = await fetch(`${baseUrl}/api/v1/protected`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hello: "world" }),
    });
    assert.equal(rMissing.status, 401);
    assert.equal(
      ((await rMissing.json()) as { error: { code: string } }).error.code,
      "BFF_INTEGRITY_MISSING"
    );

    // 2. Expired timestamp (> 60s skew)
    const staleBody = JSON.stringify({ step: 2 });
    const staleTs = String(Math.floor(Date.now() / 1000) - 180);
    const rStale = await fetch(`${baseUrl}/api/v1/protected`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...buildSignedHeaders({
          secret: TEST_BFF_SECRET,
          method: "POST",
          path: "/api/v1/protected",
          body: staleBody,
          timestamp: staleTs,
        }),
      },
      body: staleBody,
    });
    assert.equal(rStale.status, 401);
    assert.equal(
      ((await rStale.json()) as { error: { code: string } }).error.code,
      "BFF_TIMESTAMP_EXPIRED"
    );

    // 3. Tampered body after signing
    const originalBody = JSON.stringify({ amount: 100 });
    const tamperedBody = JSON.stringify({ amount: 999999 });
    const rTamper = await fetch(`${baseUrl}/api/v1/protected`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...buildSignedHeaders({
          secret: TEST_BFF_SECRET,
          method: "POST",
          path: "/api/v1/protected",
          body: originalBody,
        }),
      },
      body: tamperedBody,
    });
    assert.equal(rTamper.status, 401);
    assert.equal(
      ((await rTamper.json()) as { error: { code: string } }).error.code,
      "BFF_BODY_TAMPERED"
    );

    // 4. Forged signature with wrong secret
    const body = JSON.stringify({ ok: 1 });
    const rBadSig = await fetch(`${baseUrl}/api/v1/protected`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...buildSignedHeaders({
          secret: "wrong-secret-minimum-32-characters-long-here",
          method: "POST",
          path: "/api/v1/protected",
          body,
        }),
      },
      body,
    });
    assert.equal(rBadSig.status, 401);
    assert.equal(
      ((await rBadSig.json()) as { error: { code: string } }).error.code,
      "BFF_SIGNATURE_INVALID"
    );

    // 5. Valid request passes, and replaying same nonce fails
    const fixedNonce = crypto.randomUUID();
    const signed = buildSignedHeaders({
      secret: TEST_BFF_SECRET,
      method: "POST",
      path: "/api/v1/protected",
      body,
      nonce: fixedNonce,
    });

    const rFirst = await fetch(`${baseUrl}/api/v1/protected`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...signed },
      body,
    });
    assert.equal(rFirst.status, 200);

    const rReplay = await fetch(`${baseUrl}/api/v1/protected`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...signed },
      body,
    });
    assert.equal(rReplay.status, 401);
    assert.equal(
      ((await rReplay.json()) as { error: { code: string } }).error.code,
      "BFF_NONCE_REPLAYED"
    );
  } finally {
    if (prevSecret === undefined) delete process.env.BFF_SHARED_SECRET;
    else process.env.BFF_SHARED_SECRET = prevSecret;
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDbUrl;
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;

    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

test("Rate limiter enforces sliding limit headers and falls back cleanly when Upstash Redis is unavailable", async () => {
  // Start mock failing Upstash server to verify automatic fallback in a fresh env process
  const mockUpstash = http.createServer((_req, res) => {
    res.statusCode = 500;
    res.end(JSON.stringify({ error: "Simulated Redis outage" }));
  });
  await new Promise<void>((resolve) =>
    mockUpstash.listen(0, "127.0.0.1", () => resolve())
  );
  const upstashPort = (mockUpstash.address() as AddressInfo).port;

  const { createRateLimitMiddleware } = await import("../src/middlewares/rateLimit.js");
  const { resetInMemoryStateForTests } = await import("../src/shared/stateStore.js");
  resetInMemoryStateForTests();

  const app = express();
  app.get(
    "/limited",
    createRateLimitMiddleware({
      prefix: "unit_rl",
      maxRequests: 2,
      windowSeconds: 60,
      keyFn: () => "fixed-subject",
    }),
    (_req, res) => {
      res.status(200).json({ ok: true });
    }
  );
  app.use(errorHandler);

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const r1 = await fetch(`${baseUrl}/limited`);
    assert.equal(r1.status, 200);
    assert.equal(r1.headers.get("x-ratelimit-limit"), "2");
    assert.equal(r1.headers.get("x-ratelimit-remaining"), "1");

    const r2 = await fetch(`${baseUrl}/limited`);
    assert.equal(r2.status, 200);
    assert.equal(r2.headers.get("x-ratelimit-remaining"), "0");

    const r3 = await fetch(`${baseUrl}/limited`);
    assert.equal(r3.status, 429);
    assert.ok(r3.headers.get("retry-after"));
    assert.equal(
      ((await r3.json()) as { error: { code: string } }).error.code,
      "RATE_LIMITED"
    );

    // Also verify fresh process with UPSTASH_REDIS_REST_URL pointing to HTTP 500 falls back cleanly
    const { execFileSync } = await import("node:child_process");
    const path = await import("node:path");
    const storePath = path.join(process.cwd(), "dist", "shared", "stateStore.js");
    const out = execFileSync(
      process.execPath,
      [
        "-e",
        `const { incrementRateLimitCounter } = require(${JSON.stringify(storePath)});
         incrementRateLimitCounter("outage-bucket", 60).then(r => { console.log(JSON.stringify(r)); });`,
      ],
      {
        env: {
          ...process.env,
          NODE_ENV: "test",
          DATABASE_URL: "",
          UPSTASH_REDIS_REST_URL: `http://127.0.0.1:${upstashPort}`,
          UPSTASH_REDIS_REST_TOKEN: "mock-token",
        },
        encoding: "utf8",
      }
    );
    const parsedOut = JSON.parse(out.trim()) as {
      count: number;
      backend: string;
    };
    assert.equal(parsedOut.count, 1);
    assert.equal(parsedOut.backend, "memory");
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
    await new Promise<void>((resolve, reject) =>
      mockUpstash.close((err) => (err ? reject(err) : resolve()))
    );
  }
});

test("Auth, RBAC, and demo-isolation middlewares enforce strict role boundaries", async () => {
  const { requireAuth, requireNonDemo, requireRole } =
    await import("../src/middlewares/auth.js");
  const makeReq = (auth?: express.Request["auth"]) => ({ auth }) as express.Request;
  const noopRes = {} as express.Response;

  // Unauthenticated blocked
  let capturedErr: unknown;
  requireAuth(makeReq(undefined), noopRes, (err?: unknown) => {
    capturedErr = err;
  });
  assert.equal((capturedErr as { statusCode: number }).statusCode, 401);

  // DEMO_USER blocked from ADMIN role and requireNonDemo
  const demoAuth: NonNullable<express.Request["auth"]> = {
    sessionId: "s-1",
    userId: "u-demo",
    role: "DEMO_USER",
    isDemo: true,
    displayName: "Demo Visitor",
    email: null,
    demoExpiresAt: new Date(Date.now() + 3600_000),
    sessionExpiresAt: new Date(Date.now() + 3600_000),
  };

  capturedErr = undefined;
  requireRole("ADMIN")(makeReq(demoAuth), noopRes, (err?: unknown) => {
    capturedErr = err;
  });
  assert.equal((capturedErr as { statusCode: number }).statusCode, 403);

  capturedErr = undefined;
  requireNonDemo(makeReq(demoAuth), noopRes, (err?: unknown) => {
    capturedErr = err;
  });
  assert.equal((capturedErr as { code: string }).code, "DEMO_ACCESS_FORBIDDEN");

  // ADMIN passes requireRole("ADMIN")
  const adminAuth: NonNullable<express.Request["auth"]> = {
    ...demoAuth,
    role: "ADMIN",
    isDemo: false,
    demoExpiresAt: null,
  };
  capturedErr = undefined;
  requireRole("ADMIN")(makeReq(adminAuth), noopRes, (err?: unknown) => {
    capturedErr = err;
  });
  assert.equal(capturedErr, undefined);
});
