const CSRF_COOKIE_NAME = "rf_csrf";

function readBrowserCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const pairs = document.cookie ? document.cookie.split("; ") : [];
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx);
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1));
    }
  }
  return null;
}

async function ensureBrowserCsrfToken(): Promise<string> {
  const existing = readBrowserCookie(CSRF_COOKIE_NAME);
  if (existing) return existing;

  const res = await fetch("/api/bff/auth/csrf", {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error("Unable to initialize CSRF protection token.");
  }
  const data = (await res.json()) as { csrfToken: string };
  return data.csrfToken;
}

export async function bffFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const csrfToken = await ensureBrowserCsrfToken();
    headers.set("X-CSRF-Token", csrfToken);
    if (init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
  }

  return fetch(path.startsWith("/api/bff") ? path : `/api/bff${path}`, {
    ...init,
    method,
    headers,
    credentials: "same-origin",
    cache: "no-store",
  });
}
