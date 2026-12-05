import { NextRequest, NextResponse } from "next/server";
import { getBffSharedSecret } from "@/lib/bff/config";
import { clearSessionCookie, verifyCsrfRequest } from "@/lib/bff/cookies";
import { forwardToExpress } from "@/lib/bff/proxy";

const ALLOWED_TOP_LEVEL_PREFIXES = new Set([
  "preferences",
  "destinations",
  "saved",
  "planner",
  "trips",
  "shared",
  "discovery",
  "bookings",
  "payments",
  "admin",
]);

const SAFE_SEGMENT_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function validateBackendPath(segments: string[], search: string): string | null {
  if (segments.length === 0) return null;
  const first = segments[0];
  if (!first || !ALLOWED_TOP_LEVEL_PREFIXES.has(first)) {
    return null;
  }
  for (const segment of segments) {
    if (!SAFE_SEGMENT_RE.test(segment)) {
      return null;
    }
  }
  return `/api/v1/${segments.join("/")}${search}`;
}

async function handleProxy(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const backendPath = validateBackendPath(path, req.nextUrl.search);

  if (!backendPath) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Invalid BFF proxy route." } },
      { status: 404 }
    );
  }

  const method = req.method.toUpperCase();
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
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
  }

  const bodyText = ["POST", "PUT", "PATCH", "DELETE"].includes(method)
    ? await req.text()
    : "";

  const result = await forwardToExpress({
    req,
    backendPath,
    method,
    bodyText,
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

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
