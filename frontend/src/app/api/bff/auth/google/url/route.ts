import { NextRequest, NextResponse } from "next/server";
import { setOAuthTxCookie } from "@/lib/bff/cookies";
import { forwardToExpress } from "@/lib/bff/proxy";
import { sanitizeReturnTo } from "@/lib/bff/redirect";

export async function GET(req: NextRequest) {
  const safeReturnTo = sanitizeReturnTo(req.nextUrl.searchParams.get("returnTo"));
  const backendPath = `/api/v1/auth/google/url?returnTo=${encodeURIComponent(safeReturnTo)}`;

  const result = await forwardToExpress({
    req,
    backendPath,
    method: "GET",
  });

  if (result.status !== 200) {
    return NextResponse.json(result.data, {
      status: result.status,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const payload = result.data as {
    authorizationUrl: string;
    stateHash: string;
    expiresInSeconds: number;
  };

  const res = NextResponse.json(
    {
      authorizationUrl: payload.authorizationUrl,
      expiresInSeconds: payload.expiresInSeconds,
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );

  setOAuthTxCookie(res, payload.stateHash);
  return res;
}
