import { NextRequest, NextResponse } from "next/server";
import { getBffSharedSecret } from "@/lib/bff/config";
import {
  clearGuestDraftCookie,
  DEMO_VISITOR_COOKIE_NAME,
  GUEST_DRAFT_COOKIE_NAME,
  maxAgeFromIsoExpiry,
  setSessionCookie,
  verifyCsrfRequest,
} from "@/lib/bff/cookies";
import { forwardToExpress } from "@/lib/bff/proxy";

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

  const visitorKey = req.cookies.get(DEMO_VISITOR_COOKIE_NAME)?.value?.trim();
  if (!visitorKey) {
    return NextResponse.json(
      {
        error: {
          code: "DEMO_VISITOR_MISSING",
          message: "Request a demo verification code before verifying.",
        },
      },
      { status: 401 }
    );
  }

  let body: { challengeId?: string; demoPhone?: string; otp?: string };
  try {
    body = (await req.json()) as {
      challengeId?: string;
      demoPhone?: string;
      otp?: string;
    };
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Malformed JSON body." } },
      { status: 400 }
    );
  }

  const guestDraftToken = req.cookies.get(GUEST_DRAFT_COOKIE_NAME)?.value;

  const result = await forwardToExpress({
    req,
    backendPath: "/api/v1/auth/demo-otp/verify",
    method: "POST",
    bodyText: JSON.stringify({
      challengeId: body.challengeId,
      demoPhone: body.demoPhone,
      otp: body.otp,
      visitorKey,
      ...(guestDraftToken ? { guestDraftToken } : {}),
    }),
  });

  if (result.status !== 200) {
    return NextResponse.json(result.data, {
      status: result.status,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const payload = result.data as {
    user: unknown;
    sessionToken: string;
    expiresAt: string;
    mergedGuestTripsCount: number;
  };

  const res = NextResponse.json(
    {
      user: payload.user,
      mergedGuestTripsCount: payload.mergedGuestTripsCount,
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );

  setSessionCookie(res, payload.sessionToken, maxAgeFromIsoExpiry(payload.expiresAt));
  if (guestDraftToken) {
    clearGuestDraftCookie(res);
  }

  return res;
}
