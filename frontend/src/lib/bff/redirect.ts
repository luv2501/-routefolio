const ALLOWED_INTERNAL_PREFIXES = [
  "/",
  "/plan",
  "/trips",
  "/destinations",
  "/saved",
  "/discover",
  "/bookings",
  "/onboarding",
  "/settings",
  "/how-it-works",
  "/admin",
] as const;

export function sanitizeReturnTo(raw?: string | null): string {
  const fallback = "/plan";
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return fallback;
  }
  if (/[\r\n\t\\@]/.test(trimmed) || /^[a-zA-Z]+:/i.test(trimmed)) {
    return fallback;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, "https://routefolio.local");
  } catch {
    return fallback;
  }

  if (parsed.origin !== "https://routefolio.local") {
    return fallback;
  }

  const pathname = parsed.pathname;
  const isAllowed = ALLOWED_INTERNAL_PREFIXES.some(
    (prefix) =>
      pathname === prefix || (prefix !== "/" && pathname.startsWith(`${prefix}/`))
  );

  if (!isAllowed) {
    return fallback;
  }

  return `${pathname}${parsed.search}`;
}
