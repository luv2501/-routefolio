import crypto from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { getAllowedSiteOrigins } from "./config";

export const SESSION_COOKIE_NAME = "rf_session";
export const CSRF_COOKIE_NAME = "rf_csrf";
export const GUEST_DRAFT_COOKIE_NAME = "rf_guest_draft";
export const OAUTH_TX_COOKIE_NAME = "rf_oauth_tx";
export const DEMO_VISITOR_COOKIE_NAME = "rf_demo_visitor";

const IS_PROD = process.env.NODE_ENV === "production";

function hmacHex(secret: string, value: string): string {
  return crypto.createHmac("sha256", secret).update(value).digest("hex");
}

function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createSignedCsrfToken(secret: string): string {
  const nonce = crypto.randomBytes(24).toString("hex");
  const sig = hmacHex(secret, nonce);
  return `${nonce}.${sig}`;
}

export function verifySignedCsrfToken(secret: string, token: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [nonce, sig] = parts;
  if (!nonce || !sig || !/^[a-f0-9]{48}$/i.test(nonce)) {
    return false;
  }
  const expectedSig = hmacHex(secret, nonce);
  return timingSafeEqualStrings(expectedSig, sig);
}

export function setSessionCookie(
  res: NextResponse,
  sessionToken: string,
  maxAgeSeconds = 60 * 60 * 24 * 7
): void {
  res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSeconds,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export function setCsrfCookie(res: NextResponse, csrfToken: string): void {
  res.cookies.set(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: IS_PROD,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
}

export function setOAuthTxCookie(res: NextResponse, stateHash: string): void {
  res.cookies.set(OAUTH_TX_COOKIE_NAME, stateHash, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10,
  });
}

export function clearOAuthTxCookie(res: NextResponse): void {
  res.cookies.set(OAUTH_TX_COOKIE_NAME, "", {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export function setDemoVisitorCookie(res: NextResponse, visitorKey: string): void {
  res.cookies.set(DEMO_VISITOR_COOKIE_NAME, visitorKey, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
}

export function setGuestDraftCookie(res: NextResponse, guestDraftToken: string): void {
  res.cookies.set(GUEST_DRAFT_COOKIE_NAME, guestDraftToken, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 48,
  });
}

export function clearGuestDraftCookie(res: NextResponse): void {
  res.cookies.set(GUEST_DRAFT_COOKIE_NAME, "", {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export function maxAgeFromIsoExpiry(expiresAtIso?: string): number {
  if (!expiresAtIso) return 60 * 60 * 24 * 7;
  const diffSeconds = Math.floor((new Date(expiresAtIso).getTime() - Date.now()) / 1000);
  return Math.max(60, diffSeconds);
}

export type CsrfCheckResult =
  { ok: true } | { ok: false; status: number; code: string; message: string };

export function verifyCsrfRequest(req: NextRequest, secret: string): CsrfCheckResult {
  const originHeader = req.headers.get("origin");
  if (originHeader) {
    const allowed = getAllowedSiteOrigins(req.nextUrl.origin);
    if (!allowed.includes(originHeader)) {
      return {
        ok: false,
        status: 403,
        code: "CSRF_ORIGIN_FORBIDDEN",
        message: "Cross-origin mutating request rejected.",
      };
    }
  }

  const cookieToken = req.cookies.get(CSRF_COOKIE_NAME)?.value?.trim();
  const headerToken = req.headers.get("x-csrf-token")?.trim();

  if (!cookieToken || !headerToken) {
    return {
      ok: false,
      status: 403,
      code: "CSRF_TOKEN_MISSING",
      message: "Missing CSRF cookie or X-CSRF-Token header.",
    };
  }

  if (!timingSafeEqualStrings(cookieToken, headerToken)) {
    return {
      ok: false,
      status: 403,
      code: "CSRF_TOKEN_MISMATCH",
      message: "CSRF token verification failed.",
    };
  }

  if (!verifySignedCsrfToken(secret, headerToken)) {
    return {
      ok: false,
      status: 403,
      code: "CSRF_TOKEN_INVALID",
      message: "Invalid or forged CSRF token.",
    };
  }

  return { ok: true };
}
