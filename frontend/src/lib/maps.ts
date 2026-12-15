export const OPENFREEMAP_STYLES = {
  light: "https://tiles.openfreemap.org/styles/liberty",
  dark: "https://tiles.openfreemap.org/styles/dark",
} as const;

export const OPENFREEMAP_ATTRIBUTION =
  "OpenFreeMap · © OpenMapTiles · Data from OpenStreetMap (ODbL)";

export function isValidIndiaCoord(
  lat: number | null | undefined,
  lng: number | null | undefined
): lat is number {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 5.0 &&
    lat <= 38.5 &&
    lng >= 67.0 &&
    lng <= 98.5
  );
}

export function buildGoogleMapsPlaceUrl(params: {
  lat?: number | null;
  lng?: number | null;
  query?: string;
}): string {
  if (isValidIndiaCoord(params.lat, params.lng)) {
    const q = `${params.lat},${params.lng}`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    params.query?.trim() || "India"
  )}`;
}

export function buildGoogleMapsDirectionsUrl(
  points: Array<{ lat: number; lng: number }>
): string | null {
  const valid = points.filter((p) => isValidIndiaCoord(p.lat, p.lng));
  if (valid.length < 2) return null;
  const origin = `${valid[0]!.lat},${valid[0]!.lng}`;
  const destination = `${valid[valid.length - 1]!.lat},${valid[valid.length - 1]!.lng}`;
  const middle = valid
    .slice(1, -1)
    .slice(0, 8)
    .map((p) => `${p.lat},${p.lng}`);
  const qs = new URLSearchParams({
    api: "1",
    origin,
    destination,
  });
  if (middle.length > 0) {
    qs.set("waypoints", middle.join("|"));
  }
  return `https://www.google.com/maps/dir/?${qs.toString()}`;
}
