import { NextRequest, NextResponse } from "next/server";
import { getBffSharedSecret } from "@/lib/bff/config";
import {
  clearGuestDraftCookie,
  clearOAuthTxCookie,
  GUEST_DRAFT_COOKIE_NAME,
  maxAgeFromIsoExpiry,
  OAUTH_TX_COOKIE_NAME,
  setSessionCookie,
  verifyCsrfRequest,
} from "@/lib/bff/cookies";
import { forwardToExpress } from "@/lib/bff/proxy";
import { sanitizeReturnTo } from "@/lib/bff/redirect";

export async function POST(req: NextRequest) {
  const secret = getBffSharedSecret();
  if (!secret) {
    return NextResponse.json(
      {
        error: {
          code: "BFF_CONFIG_MISSING",
          message: "BFF shared signing secret is not configured.",
        },
      },
      { status: 503 }
    );
  }

  const csrfCheck = verifyCsrfRequest(req, secret);
  if (!csrfCheck.ok) {
    return NextResponse.json(
      { error: { code: csrfCheck.code, message: csrfCheck.message } },
      { status: csrfCheck.status }
    );
  }

  let body: { code?: string; state?: string };
  try {
    body = (await req.json()) as { code?: string; state?: string };
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Malformed JSON body." } },
      { status: 400 }
    );
  }

  const expectedStateHash = req.cookies.get(OAUTH_TX_COOKIE_NAME)?.value;
  const guestDraftToken = req.cookies.get(GUEST_DRAFT_COOKIE_NAME)?.value;

  const forwardedBody = JSON.stringify({
    code: body.code,
    state: body.state,
    ...(expectedStateHash ? { expectedStateHash } : {}),
    ...(guestDraftToken ? { guestDraftToken } : {}),
  });

  const result = await forwardToExpress({
    req,
    backendPath: "/api/v1/auth/google/callback",
    method: "POST",
    bodyText: forwardedBody,
  });

  if (result.status !== 200) {
    const errRes = NextResponse.json(result.data, {
      status: result.status,
      headers: { "Cache-Control": "no-store" },
    });
    clearOAuthTxCookie(errRes);
    return errRes;
  }

  const payload = result.data as {
    user: unknown;
    sessionToken: string;
    expiresAt: string;
    returnTo?: string;
    mergedGuestTripsCount: number;
  };

  const res = NextResponse.json(
    {
      user: payload.user,
      returnTo: sanitizeReturnTo(payload.returnTo),
      mergedGuestTripsCount: payload.mergedGuestTripsCount,
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );

  clearOAuthTxCookie(res);
  setSessionCookie(res, payload.sessionToken, maxAgeFromIsoExpiry(payload.expiresAt));
  if (guestDraftToken) {
    clearGuestDraftCookie(res);
  }

  return res;
}
