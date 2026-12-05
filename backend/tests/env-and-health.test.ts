import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import type { AddressInfo } from "node:net";
import path from "node:path";
import test from "node:test";
import { normalizePostgresSslUrl } from "../src/shared/dbUrl.js";
import {
  assertNonShowcaseActorId,
  SHOWCASE_FIXTURE_USER_ID,
  scopeOwnedBookingWhere,
  scopeOwnedTripWhere,
} from "../src/shared/ownership.js";

test("Express app health endpoint and security middleware handle valid, invalid, and untrusted requests", async () => {
  const prevDbUrl = process.env.DATABASE_URL;
  const prevDirectUrl = process.env.DIRECT_URL;
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = "";
  process.env.DIRECT_URL = "";

  const { createApp } = await import("../src/app.js");
  const app = createApp();
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(healthRes.status, 200);
    assert.ok(healthRes.headers.get("x-request-id"));
    assert.equal(healthRes.headers.get("x-powered-by"), null);
    assert.equal(healthRes.headers.get("x-content-type-options"), "nosniff");
    const healthBody = (await healthRes.json()) as {
      status: string;
      checks: { database: { status: string } };
    };
    assert.equal(healthBody.status, "ok");
    assert.equal(healthBody.checks.database.status, "not_configured");

    const notFoundRes = await fetch(`${baseUrl}/api/v1/missing-route`);
    assert.equal(notFoundRes.status, 404);
    const notFoundJson = (await notFoundRes.json()) as { error: { code: string } };
    assert.equal(notFoundJson.error.code, "NOT_FOUND");

    const badJsonRes = await fetch(`${baseUrl}/api/v1/health`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad",
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonBody = (await badJsonRes.json()) as { error: { code: string } };
    assert.equal(badJsonBody.error.code, "INVALID_JSON");

    const deniedCorsRes = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { Origin: "https://untrusted.example" },
    });
    assert.equal(deniedCorsRes.status, 403);
    const deniedCorsBody = (await deniedCorsRes.json()) as {
      error: { code: string };
    };
    assert.equal(deniedCorsBody.error.code, "CORS_FORBIDDEN");
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDbUrl;
    if (prevDirectUrl === undefined) delete process.env.DIRECT_URL;
    else process.env.DIRECT_URL = prevDirectUrl;
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

test("Environment startup guard blocks live payment credentials and invalid database URLs", () => {
  const envModulePath = path.join(process.cwd(), "dist", "config", "env.js");

  assert.throws(
    () => {
      execFileSync(
        process.execPath,
        ["-e", `require(${JSON.stringify(envModulePath)})`],
        {
          env: { ...process.env, TEST_LIVE_CRED: "rzp_live_blocked" },
          stdio: "pipe",
        }
      );
    },
    (err: unknown) => {
      const stderr = String((err as { stderr?: Buffer }).stderr ?? "");
      return stderr.includes("Startup security guard blocked live payment credential");
    }
  );

  assert.throws(
    () => {
      execFileSync(
        process.execPath,
        ["-e", `require(${JSON.stringify(envModulePath)})`],
        {
          env: { ...process.env, DATABASE_URL: "mysql://bad-protocol/db" },
          stdio: "pipe",
        }
      );
    },
    (err: unknown) => {
      const stderr = String((err as { stderr?: Buffer }).stderr ?? "");
      return stderr.includes("postgresql:// or postgres://");
    }
  );
});

test("SSL URL normalizer upgrades sslmode=require to verify-full without weakening TLS", () => {
  const normalized = normalizePostgresSslUrl(
    "postgresql://user:pass@ep-demo-pooler.neon.tech/neondb?sslmode=require"
  );
  assert.ok(normalized.includes("sslmode=verify-full"));

  const explicitCompat = normalizePostgresSslUrl(
    "postgresql://user:pass@ep-demo-pooler.neon.tech/neondb?uselibpqcompat=true&sslmode=require"
  );
  assert.ok(explicitCompat.includes("sslmode=require"));
});

test("Showcase fixture account is strictly isolated from unrelated user trip and booking scopes", () => {
  assert.throws(
    () => assertNonShowcaseActorId(SHOWCASE_FIXTURE_USER_ID),
    /Showcase fixture account/
  );

  const unrelatedUserId = "11111111-1111-4111-8111-111111111111";
  const tripWhere = scopeOwnedTripWhere(unrelatedUserId);
  const bookingWhere = scopeOwnedBookingWhere(unrelatedUserId);

  assert.equal(tripWhere.userId, unrelatedUserId);
  assert.equal(tripWhere.user.isActive, true);
  assert.equal(bookingWhere.userId, unrelatedUserId);
  assert.equal(bookingWhere.user.isActive, true);
});
