import { NextRequest, NextResponse } from "next/server";
import { getBffSharedSecret } from "@/lib/bff/config";
import {
  createSignedCsrfToken,
  CSRF_COOKIE_NAME,
  setCsrfCookie,
  verifySignedCsrfToken,
} from "@/lib/bff/cookies";

export async function GET(req: NextRequest) {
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

  const existing = req.cookies.get(CSRF_COOKIE_NAME)?.value?.trim();
  const csrfToken =
    existing && verifySignedCsrfToken(secret, existing)
      ? existing
      : createSignedCsrfToken(secret);

  const res = NextResponse.json(
    { csrfToken },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );
  setCsrfCookie(res, csrfToken);
  return res;
}
