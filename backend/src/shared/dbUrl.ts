/**
 * Normalizes PostgreSQL connection strings so `sslmode=require` explicitly maps
 * to `sslmode=verify-full` (matching pg v9 / libpq verification semantics without
 * weakening TLS certificate validation).
 */
export function normalizePostgresSslUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return trimmed;

  const parsed = new URL(trimmed);
  const sslMode = parsed.searchParams.get("sslmode");
  const hasLibpqCompat = parsed.searchParams.has("uselibpqcompat");

  if (
    !hasLibpqCompat &&
    (sslMode === "require" || sslMode === "prefer" || sslMode === "verify-ca")
  ) {
    parsed.searchParams.set("sslmode", "verify-full");
  }

  return parsed.toString();
}
