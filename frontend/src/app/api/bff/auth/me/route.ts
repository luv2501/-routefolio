import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/bff/cookies";
import { forwardToExpress } from "@/lib/bff/proxy";

export async function GET(req: NextRequest) {
  const result = await forwardToExpress({
    req,
    backendPath: "/api/v1/auth/me",
    method: "GET",
  });

  const res = NextResponse.json(result.data, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });

  if (result.status === 401 && result.hasSessionCookie) {
    clearSessionCookie(res);
  }

  return res;
}
