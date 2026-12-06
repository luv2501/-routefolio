import { NextRequest, NextResponse } from "next/server";
import { getBffSharedSecret } from "@/lib/bff/config";
import {
  GUEST_DRAFT_COOKIE_NAME,
  setGuestDraftCookie,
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

  const existingToken = req.cookies.get(GUEST_DRAFT_COOKIE_NAME)?.value;
  const result = await forwardToExpress({
    req,
    backendPath: "/api/v1/auth/guest/session",
    method: "POST",
    bodyText: JSON.stringify(existingToken ? { guestDraftToken: existingToken } : {}),
  });

  if (result.status !== 200) {
    return NextResponse.json(result.data, {
      status: result.status,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const payload = result.data as {
    guestDraftToken: string;
    isNew: boolean;
  };

  const res = NextResponse.json(
    { status: "guest_ready", isNew: payload.isNew },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );
  setGuestDraftCookie(res, payload.guestDraftToken);
  return res;
}
