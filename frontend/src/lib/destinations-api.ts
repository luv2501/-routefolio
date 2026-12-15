import { bffFetch } from "@/lib/api-client";
import { readApiError } from "@/lib/auth/types";
import type { OsmHotelReference } from "@/lib/discovery-api";

export type DestinationCategoryCode =
  "MOUNTAINS" | "BEACHES" | "HERITAGE" | "NATURE" | "SPIRITUAL" | "METRO";

export type IndiaRegionCode =
  "NORTH" | "SOUTH" | "EAST" | "WEST" | "CENTRAL" | "NORTHEAST" | "ISLANDS";

export type BestMonthCode =
  | "Jan"
  | "Feb"
  | "Mar"
  | "Apr"
  | "May"
  | "Jun"
  | "Jul"
  | "Aug"
  | "Sep"
  | "Oct"
  | "Nov"
  | "Dec";

export type DestinationSortOption =
  "featured" | "budget_asc" | "budget_desc" | "name_asc";

export interface DestinationListItem {
  id: string;
  slug: string;
  name: string;
  state: string;
  region: IndiaRegionCode;
  category: DestinationCategoryCode;
  secondaryCategories: DestinationCategoryCode[];
  summary: string;
  bestMonths: string[];
  idealNightsMin: number;
  idealNightsMax: number;
  nearestHubCity: string;
  budgetLowPaise: number;
  budgetMidPaise: number;
  budgetComfortPaise: number;
  budgetNotes: string;
  activities: string[];
  lat: number;
  lng: number;
  imageUrl: string;
  imageSourcePage: string;
  imageAttribution: string;
  imageLicense: string;
  imageLicenseUrl: string;
  isFeatured: boolean;
}

export interface DestinationCuratedSpot {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  defaultDurationMins: number;
  lat: number;
  lng: number;
  sourceUrl: string | null;
}

export interface DestinationSampleStay {
  id: string;
  code: string;
  name: string;
  tier: "BUDGET" | "BALANCED" | "COMFORT";
  locality: string;
  pricePerNightPaise: number;
  amenities: string[];
  isSandbox: boolean;
}

export interface DestinationSampleTransport {
  id: string;
  code: string;
  originCity: string;
  originCode?: string | null;
  originTerminal?: string | null;
  arrivalCity?: string | null;
  arrivalCode?: string | null;
  arrivalTerminal?: string | null;
  onwardTransferNote?: string | null;
  mode: "FLIGHT" | "TRAIN" | "BUS";
  carrierName: string;
  departureTime: string;
  durationMins: number;
  pricePerPersonPaise: number;
  isSandbox: boolean;
  arrivalAirportName?: string | null;
  arrivalCoords?: { lat: number; lng: number } | null;
}

export interface DestinationDetail extends DestinationListItem {
  description: string;
  curatedSpots: DestinationCuratedSpot[];
  sampleStays: DestinationSampleStay[];
  sampleTransports: DestinationSampleTransport[];
  realHotelReferences?: OsmHotelReference[];
  relatedDestinations: DestinationListItem[];
}

export interface ListDestinationsResponse {
  items: DestinationListItem[];
  totalCount: number;
  catalogCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  appliedFilters: {
    q: string | null;
    region: IndiaRegionCode | null;
    category: DestinationCategoryCode | null;
    month: BestMonthCode | null;
    maxBudgetPaise: number | null;
    featuredOnly: boolean;
    sort: DestinationSortOption;
  };
}

export interface ListDestinationsParams {
  q?: string;
  region?: IndiaRegionCode | "ALL";
  category?: DestinationCategoryCode | "ALL";
  month?: BestMonthCode | "ALL";
  maxBudgetPaise?: number | null;
  featuredOnly?: boolean;
  sort?: DestinationSortOption;
  page?: number;
  pageSize?: number;
}

export const INDIA_REGION_OPTIONS: ReadonlyArray<{
  value: IndiaRegionCode | "ALL";
  label: string;
}> = [
  { value: "ALL", label: "All regions" },
  { value: "NORTH", label: "North India" },
  { value: "SOUTH", label: "South India" },
  { value: "WEST", label: "West India" },
  { value: "EAST", label: "East India" },
  { value: "CENTRAL", label: "Central India" },
  { value: "NORTHEAST", label: "Northeast India" },
  { value: "ISLANDS", label: "Islands & Coasts" },
];

export const DESTINATION_CATEGORY_OPTIONS: ReadonlyArray<{
  value: DestinationCategoryCode | "ALL";
  label: string;
}> = [
  { value: "ALL", label: "All" },
  { value: "MOUNTAINS", label: "Mountains" },
  { value: "BEACHES", label: "Beaches" },
  { value: "HERITAGE", label: "Heritage" },
  { value: "NATURE", label: "Nature" },
  { value: "SPIRITUAL", label: "Spiritual" },
  { value: "METRO", label: "City & Metro" },
];

export const BUDGET_CEILING_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
  paise: number | null;
}> = [
  { value: "ALL", label: "Any budget", paise: null },
  { value: "850000", label: "Up to ₹8,500", paise: 850000 },
  { value: "1100000", label: "Up to ₹11,000", paise: 1100000 },
  { value: "1500000", label: "Up to ₹15,000", paise: 1500000 },
  { value: "2000000", label: "Up to ₹20,000", paise: 2000000 },
];

export const BEST_MONTH_OPTIONS: ReadonlyArray<{
  value: BestMonthCode | "ALL";
  label: string;
}> = [
  { value: "ALL", label: "Any season" },
  { value: "Jan", label: "Jan" },
  { value: "Feb", label: "Feb" },
  { value: "Mar", label: "Mar" },
  { value: "Apr", label: "Apr" },
  { value: "May", label: "May" },
  { value: "Jun", label: "Jun" },
  { value: "Jul", label: "Jul" },
  { value: "Aug", label: "Aug" },
  { value: "Sep", label: "Sep" },
  { value: "Oct", label: "Oct" },
  { value: "Nov", label: "Nov" },
  { value: "Dec", label: "Dec" },
];

export const DESTINATION_SORT_OPTIONS_LIST: ReadonlyArray<{
  value: DestinationSortOption;
  label: string;
}> = [
  { value: "featured", label: "Featured" },
  { value: "budget_asc", label: "Budget: Low–High" },
  { value: "budget_desc", label: "Budget: High–Low" },
  { value: "name_asc", label: "Name: A–Z" },
];

const REGION_LABEL_MAP: Record<IndiaRegionCode, string> = {
  NORTH: "North India",
  SOUTH: "South India",
  EAST: "East India",
  WEST: "West India",
  CENTRAL: "Central India",
  NORTHEAST: "Northeast India",
  ISLANDS: "Islands",
};

const CATEGORY_LABEL_MAP: Record<DestinationCategoryCode, string> = {
  MOUNTAINS: "Mountains",
  BEACHES: "Beaches",
  HERITAGE: "Heritage",
  NATURE: "Nature",
  SPIRITUAL: "Spiritual",
  METRO: "City & Metro",
};

export function formatRegionLabel(region: IndiaRegionCode): string {
  return REGION_LABEL_MAP[region] ?? region;
}

export function formatCategoryLabel(category: DestinationCategoryCode): string {
  return CATEGORY_LABEL_MAP[category] ?? category;
}

export function formatBestMonthsCompact(months: string[]): string {
  if (!months || months.length === 0) return "Year-round";
  if (months.length <= 3) return months.join(" · ");
  return `${months[0]}–${months[months.length - 1]}`;
}

export function formatEditorialText(text: string): string {
  return text
    .replace(/\s*\([^)]*(?:\[[^\]]+\]|[\u0080-\uFFFF])[^)]*\)/g, "")
    .replace(/\s*\[[^\]]+\]/g, "")
    .replace(/\(\s*,\s*/g, "(")
    .replace(/\(\s*\)/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function formatTransportModeLabel(mode: "FLIGHT" | "TRAIN" | "BUS"): string {
  switch (mode) {
    case "FLIGHT":
      return "Flight";
    case "TRAIN":
      return "Train";
    case "BUS":
      return "Bus";
  }
}

export function formatDurationCompact(mins: number): string {
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours === 0) return `${remMins} min`;
  if (remMins === 0) return `${hours} hr`;
  return `${hours} hr ${remMins} min`;
}

export async function fetchDestinations(
  params: ListDestinationsParams,
  signal?: AbortSignal
): Promise<ListDestinationsResponse> {
  const sp = new URLSearchParams();
  if (params.q && params.q.trim()) sp.set("q", params.q.trim());
  if (params.region && params.region !== "ALL") sp.set("region", params.region);
  if (params.category && params.category !== "ALL") sp.set("category", params.category);
  if (params.month && params.month !== "ALL") sp.set("month", params.month);
  if (typeof params.maxBudgetPaise === "number" && params.maxBudgetPaise > 0) {
    sp.set("maxBudgetPaise", String(params.maxBudgetPaise));
  }
  if (params.featuredOnly) sp.set("featuredOnly", "true");
  if (params.sort) sp.set("sort", params.sort);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  if (params.pageSize) sp.set("pageSize", String(params.pageSize));

  const query = sp.toString();
  const res = await bffFetch(`/destinations${query ? `?${query}` : ""}`, {
    method: "GET",
    signal,
  });

  if (!res.ok) {
    const err = await readApiError(res, "Unable to load destinations right now.");
    throw new Error(err.message);
  }

  return (await res.json()) as ListDestinationsResponse;
}

export async function fetchDestinationBySlug(
  slug: string,
  signal?: AbortSignal
): Promise<DestinationDetail> {
  const safeSlug = encodeURIComponent(slug.trim().toLowerCase());
  const res = await bffFetch(`/destinations/${safeSlug}`, {
    method: "GET",
    signal,
  });

  if (!res.ok) {
    const err = await readApiError(res, "Could not load this destination.");
    throw new Error(err.message);
  }

  const data = (await res.json()) as { destination?: DestinationDetail };
  if (!data.destination) {
    throw new Error("Destination details were incomplete.");
  }
  return data.destination;
}

export interface SavedDestinationsResponse {
  items: Array<DestinationListItem & { savedAt: string }>;
  savedIds: string[];
  savedSlugs: string[];
}

export async function fetchSavedDestinations(
  signal?: AbortSignal
): Promise<SavedDestinationsResponse> {
  const res = await bffFetch("/saved", {
    method: "GET",
    signal,
  });
  if (!res.ok) {
    const err = await readApiError(res, "Unable to load your saved destinations.");
    throw new Error(err.message);
  }
  return (await res.json()) as SavedDestinationsResponse;
}

export async function saveDestinationBff(destinationId: string): Promise<void> {
  const res = await bffFetch(`/saved/${encodeURIComponent(destinationId)}`, {
    method: "POST",
  });
  if (!res.ok) {
    const err = await readApiError(res, "Could not save this destination.");
    throw new Error(err.message);
  }
}

export async function unsaveDestinationBff(destinationId: string): Promise<void> {
  const res = await bffFetch(`/saved/${encodeURIComponent(destinationId)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await readApiError(res, "Could not remove this saved destination.");
    throw new Error(err.message);
  }
}
