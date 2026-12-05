import { NextRequest, NextResponse } from "next/server";
import { getBffSharedSecret } from "@/lib/bff/config";
import { clearSessionCookie, verifyCsrfRequest } from "@/lib/bff/cookies";
import { forwardToExpress } from "@/lib/bff/proxy";

export async function DELETE(req: NextRequest) {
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
    backendPath: "/api/v1/auth/account",
    method: "DELETE",
    bodyText: "",
  });

  const res = NextResponse.json(result.data, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
  if (result.status === 200) {
    clearSessionCookie(res);
  }
  return res;
}
