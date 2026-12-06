import crypto from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../../config/env.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { generateOpaqueToken, hashOpaqueToken } from "../../shared/hmac.js";
import { sanitizeReturnTo } from "../../shared/redirect.js";
import { getPrisma } from "../../shared/prisma.js";
import { consumeEphemeralJsonOnce, setEphemeralJson } from "../../shared/stateStore.js";
import { createSessionForUser } from "./auth.service.js";
import { attachGuestDraftsToUser, cleanupExpiredAuthArtifacts } from "./guest.service.js";

const OAUTH_TX_TTL_SECONDS = 600;
const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

interface StoredOAuthTx {
  codeVerifier: string;
  nonce: string;
  returnTo: string;
}

function assertGoogleOAuthConfigured(): {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
} {
  if (!env.googleClientId || !env.googleClientSecret || !env.googleRedirectUri) {
    throw new AppError(
      503,
      "GOOGLE_OAUTH_NOT_CONFIGURED",
      "Google OAuth credentials are not configured on the server."
    );
  }
  return {
    clientId: env.googleClientId,
    clientSecret: env.googleClientSecret,
    redirectUri: env.googleRedirectUri,
  };
}

function buildPkceChallenge(verifier: string): string {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

function timingSafeEqualUtf8(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function createGoogleAuthorizationUrl(rawReturnTo?: string | null): Promise<{
  authorizationUrl: string;
  stateHash: string;
  expiresInSeconds: number;
}> {
  const { clientId, redirectUri } = assertGoogleOAuthConfigured();
  const state = generateOpaqueToken(24);
  const nonce = generateOpaqueToken(24);
  const codeVerifier = generateOpaqueToken(32);
  const codeChallenge = buildPkceChallenge(codeVerifier);
  const returnTo = sanitizeReturnTo(rawReturnTo);
  const stateHash = hashOpaqueToken(state);

  await setEphemeralJson(
    `oauth_tx:${stateHash}`,
    { codeVerifier, nonce, returnTo } satisfies StoredOAuthTx,
    OAUTH_TX_TTL_SECONDS
  );

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("nonce", nonce);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("prompt", "select_account");

  return {
    authorizationUrl: authUrl.toString(),
    stateHash,
    expiresInSeconds: OAUTH_TX_TTL_SECONDS,
  };
}

export async function completeGoogleOAuthCallback(input: {
  code: string;
  state: string;
  expectedStateHash?: string;
  guestDraftToken?: string;
}) {
  const { clientId, clientSecret, redirectUri } = assertGoogleOAuthConfigured();
  const stateHash = hashOpaqueToken(input.state);

  if (
    input.expectedStateHash &&
    !timingSafeEqualUtf8(input.expectedStateHash, stateHash)
  ) {
    throw new AppError(
      401,
      "OAUTH_STATE_MISMATCH",
      "OAuth state cookie binding mismatch."
    );
  }

  const txData = await consumeEphemeralJsonOnce<StoredOAuthTx>(`oauth_tx:${stateHash}`);
  if (!txData) {
    throw new AppError(
      401,
      "OAUTH_STATE_INVALID",
      "OAuth state token is invalid, expired, or already used."
    );
  }

  // Exchange authorization code with PKCE code_verifier
  const tokenParams = new URLSearchParams({
    code: input.code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
    code_verifier: txData.codeVerifier,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  let idToken: string | undefined;
  try {
    const tokenRes = await fetch(env.googleTokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: tokenParams.toString(),
      signal: controller.signal,
    });

    if (!tokenRes.ok) {
      throw new AppError(
        401,
        "OAUTH_TOKEN_EXCHANGE_FAILED",
        "Unable to verify Google authorization code."
      );
    }

    const tokenJson = (await tokenRes.json()) as { id_token?: string };
    idToken = tokenJson.id_token;
  } finally {
    clearTimeout(timer);
  }

  if (!idToken) {
    throw new AppError(
      401,
      "OIDC_ID_TOKEN_MISSING",
      "Google token response did not include an OpenID Connect id_token."
    );
  }

  // Cryptographically verify Google OIDC JWT signature, issuer, audience, expiry & nonce
  const jwks = createRemoteJWKSet(new URL(env.googleJwksUrl));
  let payload: Record<string, unknown>;
  try {
    const verified = await jwtVerify(idToken, jwks, {
      issuer: GOOGLE_ISSUERS,
      audience: clientId,
    });
    payload = verified.payload as Record<string, unknown>;
  } catch {
    throw new AppError(
      401,
      "OIDC_ID_TOKEN_INVALID",
      "Google OpenID Connect token verification failed."
    );
  }

  const tokenNonce = typeof payload.nonce === "string" ? payload.nonce : "";
  if (!timingSafeEqualUtf8(tokenNonce, txData.nonce)) {
    throw new AppError(
      401,
      "OIDC_NONCE_MISMATCH",
      "Google OpenID Connect nonce mismatch."
    );
  }

  const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";
  const email =
    typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const emailVerified = payload.email_verified === true;
  const displayName =
    typeof payload.name === "string" && payload.name.trim().length > 0
      ? payload.name.trim().slice(0, 120)
      : email.split("@")[0] || "Routefolio Traveler";

  if (!sub || !email || !emailVerified) {
    throw new AppError(
      401,
      "OIDC_EMAIL_UNVERIFIED",
      "Google account must provide a verified email address."
    );
  }

  await cleanupExpiredAuthArtifacts().catch(() => {});

  const isAdminEmail = env.adminEmails.includes(email);
  const prisma = getPrisma();

  const authOutcome = await prisma.$transaction(async (tx) => {
    const existingIdentity = await tx.authIdentity.findUnique({
      where: {
        provider_providerAccountId: {
          provider: "GOOGLE",
          providerAccountId: sub,
        },
      },
      include: { user: true },
    });

    let user = existingIdentity?.user ?? null;

    if (user) {
      if (!user.isActive || user.isDemo) {
        throw new AppError(
          403,
          "ACCOUNT_DISABLED",
          "This account is not permitted to sign in."
        );
      }
      const nextRole = isAdminEmail ? "ADMIN" : user.role;
      user = await tx.user.update({
        where: { id: user.id },
        data: {
          email,
          displayName,
          role: nextRole,
        },
      });
    } else {
      const existingByEmail = await tx.user.findUnique({
        where: { email },
      });

      if (existingByEmail) {
        if (!existingByEmail.isActive || existingByEmail.isDemo) {
          throw new AppError(
            403,
            "ACCOUNT_DISABLED",
            "This account is not permitted to sign in."
          );
        }
        user = await tx.user.update({
          where: { id: existingByEmail.id },
          data: {
            displayName,
            role: isAdminEmail ? "ADMIN" : existingByEmail.role,
          },
        });
      } else {
        user = await tx.user.create({
          data: {
            email,
            displayName,
            role: isAdminEmail ? "ADMIN" : "USER",
            isDemo: false,
            isActive: true,
          },
        });
      }

      await tx.authIdentity.create({
        data: {
          userId: user.id,
          provider: "GOOGLE",
          providerAccountId: sub,
        },
      });
    }

    const mergedGuestTripsCount = await attachGuestDraftsToUser(
      tx,
      user.id,
      input.guestDraftToken
    );

    await tx.auditLog.create({
      data: {
        actorUserId: user.id,
        actorIsDemo: false,
        action: "GOOGLE_OAUTH_LOGIN",
        resourceType: "user",
        resourceId: user.id,
        metadata: { mergedGuestTripsCount },
      },
    });

    return { user, mergedGuestTripsCount };
  });

  // Always rotate/mint a brand-new opaque session upon OAuth login
  const issuedSession = await createSessionForUser(authOutcome.user.id);

  return {
    user: {
      id: authOutcome.user.id,
      displayName: authOutcome.user.displayName,
      email: authOutcome.user.email,
      role: authOutcome.user.role,
      isDemo: false,
      demoExpiresAt: null,
    },
    session: issuedSession,
    returnTo: sanitizeReturnTo(txData.returnTo),
    mergedGuestTripsCount: authOutcome.mergedGuestTripsCount,
  };
}
