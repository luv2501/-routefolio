import { NextRequest, NextResponse } from "next/server";
import { getBffSharedSecret } from "@/lib/bff/config";
import { verifyCsrfRequest } from "@/lib/bff/cookies";
import { forwardToExpress } from "@/lib/bff/proxy";

export async function GET(req: NextRequest) {
  const result = await forwardToExpress({
    req,
    backendPath: "/api/v1/auth/guest/drafts",
    method: "GET",
  });

  return NextResponse.json(result.data, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}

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

  const bodyText = await req.text();
  const result = await forwardToExpress({
    req,
    backendPath: "/api/v1/auth/guest/drafts",
    method: "POST",
    bodyText,
  });

  return NextResponse.json(result.data, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}
