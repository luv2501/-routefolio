import { NextResponse } from "next/server";

export async function GET() {
  const backendBase = (
    process.env.BACKEND_INTERNAL_URL || "http://localhost:4000"
  ).replace(/\/+$/, "");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(`${backendBase}/api/v1/health`, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });

    const data = (await res.json()) as Record<string, unknown>;
    return NextResponse.json(
      {
        bff: "ok",
        backend: data,
      },
      { status: res.ok ? 200 : 503 }
    );
  } catch {
    return NextResponse.json(
      {
        bff: "ok",
        backend: {
          status: "unreachable",
        },
      },
      { status: 503 }
    );
  } finally {
    clearTimeout(timer);
  }
}
