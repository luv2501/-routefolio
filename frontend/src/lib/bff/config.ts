export function getBackendInternalUrl(): string {
  return (process.env.BACKEND_INTERNAL_URL || "http://localhost:4000").replace(
    /\/+$/,
    ""
  );
}

export function getBffSharedSecret(): string | null {
  const secret = process.env.BFF_SHARED_SECRET?.trim();
  if (!secret || secret.length < 32) {
    return null;
  }
  return secret;
}

export function getAllowedSiteOrigins(requestOrigin: string): string[] {
  const origins = new Set<string>([requestOrigin]);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (siteUrl) {
    try {
      origins.add(new URL(siteUrl).origin);
    } catch {
      // ignore invalid optional URL
    }
  }
  return [...origins];
}
