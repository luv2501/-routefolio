import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import type { AddressInfo } from "node:net";
import path from "node:path";
import test from "node:test";
import { createApp } from "../src/app.js";

test("Express app health endpoint and security middleware handle valid, invalid, and untrusted requests", async () => {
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
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

test("Environment startup guard blocks live payment credentials and invalid database URLs", () => {
  const envModulePath = path.join(process.cwd(), "dist", "config", "env.js");

  assert.throws(
    () => {
      execFileSync(process.execPath, ["-e", `require(${JSON.stringify(envModulePath)})`], {
        env: { ...process.env, TEST_LIVE_CRED: "rzp_live_blocked" },
        stdio: "pipe",
      });
    },
    (err: unknown) => {
      const stderr = String((err as { stderr?: Buffer }).stderr ?? "");
      return stderr.includes("Startup security guard blocked live payment credential");
    }
  );

  assert.throws(
    () => {
      execFileSync(process.execPath, ["-e", `require(${JSON.stringify(envModulePath)})`], {
        env: { ...process.env, DATABASE_URL: "mysql://bad-protocol/db" },
        stdio: "pipe",
      });
    },
    (err: unknown) => {
      const stderr = String((err as { stderr?: Buffer }).stderr ?? "");
      return stderr.includes("postgresql:// or postgres://");
    }
  );
});
