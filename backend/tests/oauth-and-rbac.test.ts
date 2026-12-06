import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { errorHandler } from "../src/middlewares/errorHandler.js";
import { sanitizeReturnTo } from "../src/shared/redirect.js";

test("sanitizeReturnTo blocks open redirects and preserves safe internal paths", () => {
  assert.equal(sanitizeReturnTo("/plan"), "/plan");
  assert.equal(
    sanitizeReturnTo("/destinations/munnar?month=Oct"),
    "/destinations/munnar?month=Oct"
  );
  assert.equal(sanitizeReturnTo("/trips/12345"), "/trips/12345");

  assert.equal(sanitizeReturnTo("https://evil.example/steal"), "/plan");
  assert.equal(sanitizeReturnTo("//evil.example/steal"), "/plan");
  assert.equal(sanitizeReturnTo("/\\evil.example"), "/plan");
  assert.equal(sanitizeReturnTo("javascript:alert(1)"), "/plan");
  assert.equal(sanitizeReturnTo("/plan@evil.example"), "/plan");
  assert.equal(sanitizeReturnTo("/unknown-external-route"), "/plan");
  assert.equal(sanitizeReturnTo(undefined), "/plan");
});

test("Google OAuth PKCE authorization URL and OIDC id_token nonce/audience/signature checks reject tampering", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  jwk.kid = "test-google-key-1";
  jwk.alg = "RS256";
  jwk.use = "sig";

  let nextTokenNonce = "";
  let nextTokenEmailVerified = true;
  let nextTokenAud = "test-google-client-id";

  const mockGoogle = http.createServer(async (req, res) => {
    if (req.url === "/certs") {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ keys: [jwk] }));
      return;
    }

    if (req.url === "/token" && req.method === "POST") {
      const idToken = await new SignJWT({
        email: "traveler@example.com",
        email_verified: nextTokenEmailVerified,
        name: "Test Traveler",
        nonce: nextTokenNonce,
      })
        .setProtectedHeader({ alg: "RS256", kid: "test-google-key-1" })
        .setIssuer("https://accounts.google.com")
        .setAudience(nextTokenAud)
        .setSubject("google-sub-12345")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);

      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          access_token: "mock-access",
          id_token: idToken,
          token_type: "Bearer",
        })
      );
      return;
    }

    res.statusCode = 404;
    res.end();
  });

  await new Promise<void>((resolve) =>
    mockGoogle.listen(0, "127.0.0.1", () => resolve())
  );
  const { port } = mockGoogle.address() as AddressInfo;

  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = "";
  process.env.BFF_SHARED_SECRET = "unit-test-bff-shared-secret-minimum-32-chars";
  process.env.GOOGLE_CLIENT_ID = "test-google-client-id";
  process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";
  process.env.GOOGLE_REDIRECT_URI = "http://localhost:3000/auth/callback";
  process.env.GOOGLE_JWKS_URL = `http://127.0.0.1:${port}/certs`;
  process.env.GOOGLE_TOKEN_URL = `http://127.0.0.1:${port}/token`;

  const { createGoogleAuthorizationUrl, completeGoogleOAuthCallback } =
    await import("../src/modules/auth/googleOAuth.service.js");
  const { resetInMemoryStateForTests } = await import("../src/shared/stateStore.js");
  resetInMemoryStateForTests();

  try {
    // 1. Authorization URL includes S256 PKCE, state, nonce, and sanitized returnTo
    const authInit = await createGoogleAuthorizationUrl("//evil.example");
    const authUrl = new URL(authInit.authorizationUrl);
    assert.equal(authUrl.searchParams.get("code_challenge_method"), "S256");
    assert.ok(authUrl.searchParams.get("code_challenge"));
    assert.ok(authUrl.searchParams.get("nonce"));
    const state = authUrl.searchParams.get("state")!;
    assert.ok(state);

    // 2. State hash mismatch fails
    await assert.rejects(
      () =>
        completeGoogleOAuthCallback({
          code: "auth-code-1",
          state,
          expectedStateHash: "0".repeat(64),
        }),
      (err: unknown) => (err as { code?: string }).code === "OAUTH_STATE_MISMATCH"
    );

    // 3. Wrong OIDC nonce fails (and single-use state was consumed cleanly)
    nextTokenNonce = "wrong-injected-nonce";
    await assert.rejects(
      () =>
        completeGoogleOAuthCallback({
          code: "auth-code-1",
          state,
          expectedStateHash: authInit.stateHash,
        }),
      (err: unknown) => (err as { code?: string }).code === "OIDC_NONCE_MISMATCH"
    );

    // 4. Replaying same state is rejected as single-use
    await assert.rejects(
      () =>
        completeGoogleOAuthCallback({
          code: "auth-code-1",
          state,
          expectedStateHash: authInit.stateHash,
        }),
      (err: unknown) => (err as { code?: string }).code === "OAUTH_STATE_INVALID"
    );

    // 5. Wrong OIDC audience fails
    const authInit2 = await createGoogleAuthorizationUrl("/plan");
    const authUrl2 = new URL(authInit2.authorizationUrl);
    nextTokenNonce = authUrl2.searchParams.get("nonce")!;
    nextTokenAud = "attacker-client-id";
    await assert.rejects(
      () =>
        completeGoogleOAuthCallback({
          code: "auth-code-2",
          state: authUrl2.searchParams.get("state")!,
          expectedStateHash: authInit2.stateHash,
        }),
      (err: unknown) => (err as { code?: string }).code === "OIDC_ID_TOKEN_INVALID"
    );

    // 6. Unverified email fails
    const authInit3 = await createGoogleAuthorizationUrl("/plan");
    const authUrl3 = new URL(authInit3.authorizationUrl);
    nextTokenNonce = authUrl3.searchParams.get("nonce")!;
    nextTokenAud = "test-google-client-id";
    nextTokenEmailVerified = false;
    await assert.rejects(
      () =>
        completeGoogleOAuthCallback({
          code: "auth-code-3",
          state: authUrl3.searchParams.get("state")!,
          expectedStateHash: authInit3.stateHash,
        }),
      (err: unknown) => (err as { code?: string }).code === "OIDC_EMAIL_UNVERIFIED"
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      mockGoogle.close((err) => (err ? reject(err) : resolve()))
    );
  }
});

test("Demo phone normalization and requireAdmin RBAC middleware enforce boundaries", async () => {
  const { requireAdmin } = await import("../src/middlewares/auth.js");
  const { normalizeDemoPhone } = await import("../src/modules/auth/demoOtp.service.js");

  assert.equal(normalizeDemoPhone("+91 98765-43210"), "9876543210");
  assert.equal(normalizeDemoPhone("8123456789"), "8123456789");
  assert.throws(
    () => normalizeDemoPhone("1234567890"),
    (err: unknown) => (err as { code?: string }).code === "INVALID_DEMO_PHONE"
  );

  const app = express();
  app.use((req, _res, next) => {
    const mockRole = req.header("x-test-role");
    if (mockRole === "USER" || mockRole === "ADMIN" || mockRole === "DEMO_USER") {
      req.auth = {
        sessionId: "sess-1",
        userId: "user-1",
        role: mockRole,
        isDemo: mockRole === "DEMO_USER",
        displayName: "Test Actor",
        email: mockRole === "DEMO_USER" ? null : "actor@example.com",
        demoExpiresAt: null,
        sessionExpiresAt: new Date(Date.now() + 60_000),
      };
    }
    next();
  });
  app.get("/admin-check", ...requireAdmin, (_req, res) => {
    res.status(200).json({ admin: true });
  });
  app.use(errorHandler);

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;

  try {
    const rGuest = await fetch(`http://127.0.0.1:${port}/admin-check`);
    assert.equal(rGuest.status, 401);

    const rDemo = await fetch(`http://127.0.0.1:${port}/admin-check`, {
      headers: { "x-test-role": "DEMO_USER" },
    });
    assert.equal(rDemo.status, 403);

    const rUser = await fetch(`http://127.0.0.1:${port}/admin-check`, {
      headers: { "x-test-role": "USER" },
    });
    assert.equal(rUser.status, 403);

    const rAdmin = await fetch(`http://127.0.0.1:${port}/admin-check`, {
      headers: { "x-test-role": "ADMIN" },
    });
    assert.equal(rAdmin.status, 200);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
