import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getBffSharedSecret } from "@/lib/bff/config";
import {
  DEMO_VISITOR_COOKIE_NAME,
  setDemoVisitorCookie,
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

  let body: { demoPhone?: string };
  try {
    body = (await req.json()) as { demoPhone?: string };
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Malformed JSON body." } },
      { status: 400 }
    );
  }

  const existingVisitor = req.cookies.get(DEMO_VISITOR_COOKIE_NAME)?.value?.trim();
  const visitorKey =
    existingVisitor && existingVisitor.length >= 16
      ? existingVisitor
      : crypto.randomUUID();

  const result = await forwardToExpress({
    req,
    backendPath: "/api/v1/auth/demo-otp/request",
    method: "POST",
    bodyText: JSON.stringify({
      demoPhone: body.demoPhone,
      visitorKey,
    }),
  });

  const res = NextResponse.json(result.data, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
  setDemoVisitorCookie(res, visitorKey);
  return res;
}
