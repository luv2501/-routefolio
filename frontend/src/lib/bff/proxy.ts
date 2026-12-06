import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { getBackendInternalUrl, getBffSharedSecret } from "./config";
import { GUEST_DRAFT_COOKIE_NAME, SESSION_COOKIE_NAME } from "./cookies";

export function sha256Hex(input: string): string {
  return crypto.createHash("sha256").update(input, "utf8").digest("hex");
}

export function buildSignedBffHeaders(params: {
  secret: string;
  method: string;
  backendPath: string;
  bodyText: string;
}): Record<string, string> {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomUUID();
  const bodySha256 = sha256Hex(params.bodyText);
  const canonical = `${timestamp}.${nonce}.${params.method.toUpperCase()}.${params.backendPath}.${bodySha256}`;
  const signature = crypto
    .createHmac("sha256", params.secret)
    .update(canonical)
    .digest("hex");

  return {
    "X-BFF-Timestamp": timestamp,
    "X-BFF-Nonce": nonce,
    "X-BFF-Body-SHA256": bodySha256,
    "X-BFF-Signature": signature,
  };
}

export interface ForwardResult {
  status: number;
  data: unknown;
  hasSessionCookie: boolean;
}

export async function forwardToExpress(options: {
  req: NextRequest;
  backendPath: string;
  method: string;
  bodyText?: string;
}): Promise<ForwardResult> {
  const secret = getBffSharedSecret();
  const sessionToken = options.req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const guestDraftToken = options.req.cookies.get(GUEST_DRAFT_COOKIE_NAME)?.value;

  if (!secret) {
    return {
      status: 503,
      hasSessionCookie: Boolean(sessionToken),
      data: {
        error: {
          code: "BFF_CONFIG_MISSING",
          message: "BFF shared signing secret is not configured.",
        },
      },
    };
  }

  const bodyText = options.bodyText ?? "";
  const signedHeaders = buildSignedBffHeaders({
    secret,
    method: options.method,
    backendPath: options.backendPath,
    bodyText,
  });

  const upstreamHeaders: Record<string, string> = {
    ...signedHeaders,
    Accept: "application/json",
  };

  if (bodyText.length > 0) {
    upstreamHeaders["Content-Type"] = "application/json";
  }

  if (sessionToken) {
    upstreamHeaders["X-Session-Token"] = sessionToken;
  }

  if (guestDraftToken) {
    upstreamHeaders["X-Guest-Draft-Token"] = guestDraftToken;
  }

  const idempotencyKey = options.req.headers.get("idempotency-key");
  if (idempotencyKey) {
    upstreamHeaders["Idempotency-Key"] = idempotencyKey;
  }

  const forwardedFor = options.req.headers.get("x-forwarded-for");
  if (forwardedFor) {
    upstreamHeaders["X-Forwarded-For"] = forwardedFor;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const upstreamRes = await fetch(`${getBackendInternalUrl()}${options.backendPath}`, {
      method: options.method.toUpperCase(),
      headers: upstreamHeaders,
      body:
        bodyText.length > 0 && !["GET", "HEAD"].includes(options.method.toUpperCase())
          ? bodyText
          : undefined,
      cache: "no-store",
      signal: controller.signal,
    });

    const text = await upstreamRes.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { error: { code: "UPSTREAM_INVALID_JSON", message: text } };
      }
    }

    return {
      status: upstreamRes.status,
      data: parsed,
      hasSessionCookie: Boolean(sessionToken),
    };
  } catch {
    return {
      status: 503,
      hasSessionCookie: Boolean(sessionToken),
      data: {
        error: {
          code: "BACKEND_UNREACHABLE",
          message: "Backend service is temporarily unavailable.",
        },
      },
    };
  } finally {
    clearTimeout(timer);
  }
}
