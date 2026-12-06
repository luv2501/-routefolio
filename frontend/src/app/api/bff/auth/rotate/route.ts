import { NextRequest, NextResponse } from "next/server";
import { getBffSharedSecret } from "@/lib/bff/config";
import {
  clearSessionCookie,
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

  const result = await forwardToExpress({
    req,
    backendPath: "/api/v1/auth/session/rotate",
    method: "POST",
    bodyText: "",
  });

  if (result.status !== 200) {
    const errRes = NextResponse.json(result.data, {
      status: result.status,
      headers: { "Cache-Control": "no-store" },
    });
    if (result.status === 401 && result.hasSessionCookie) {
      clearSessionCookie(errRes);
    }
    return errRes;
  }

  const payload = result.data as {
    sessionToken: string;
    expiresAt: string;
  };

  const res = NextResponse.json(
    {
      status: "rotated",
      expiresAt: payload.expiresAt,
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );

  setSessionCookie(res, payload.sessionToken, maxAgeFromIsoExpiry(payload.expiresAt));
  return res;
}
