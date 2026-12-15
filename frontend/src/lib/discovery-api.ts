import { bffFetch } from "./api-client";

export type DiscoveryTabMode = "STAYS" | "FLIGHT" | "TRAIN" | "BUS";
export type DiscoveryTransportMode = "FLIGHT" | "TRAIN" | "BUS";
export type StayTierCode = "BUDGET" | "BALANCED" | "COMFORT";

export type HotelSortOption = "price_asc" | "price_desc" | "tier" | "name_asc";
export type TransportSortOption =
  | "price_asc"
  | "price_desc"
  | "duration_asc"
  | "departure_asc";

export interface DiscoveryDestinationSummary {
  id: string;
  slug: string;
  name: string;
  state: string;
  region: string;
  category: string;
  nearestHubCity: string;
  lat: number;
  lng: number;
  imageUrl: string;
}

export interface DiscoveryHotelItem {
  id: string;
  code: string;
  name: string;
  tier: StayTierCode;
  locality: string;
  pricePerNightPaise: number;
  amenities: string[];
  isSandbox: true;
  destination: DiscoveryDestinationSummary;
  quote: {
    nights: number;
    rooms: number;
    travelers: number;
    staySubtotalPaise: number;
    perPersonPaise: number;
    currency: "INR";
    isSandbox: true;
  };
}

export interface OsmHotelReference {
  osmId: string;
  name: string;
  category: string;
  locality: string;
  lat: number;
  lng: number;
  amenities: string[];
  osmUrl: string;
  isSimulatedBooking: false;
  source: "OpenStreetMap";
  license: "ODbL (© OpenStreetMap contributors)";
  licenseUrl: "https://www.openstreetmap.org/copyright";
}

export type WeatherConditionCategory =
  | "clear"
  | "partly_cloudy"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "storm"
  | "snow";

export interface WeatherDailyForecast {
  date: string;
  minTempC: number;
  maxTempC: number;
  rainProbPct: number | null;
  weatherCode: number;
  conditionLabel: string;
  category: WeatherConditionCategory;
}

export interface DestinationWeather {
  status: "ok" | "unavailable";
  destinationSlug: string;
  destinationName: string;
  provider: "Open-Meteo";
  attribution: string;
  attributionUrl: string;
  forecastWindowDays: number;
  current: {
    tempC: number;
    humidityPct: number | null;
    windKmh: number | null;
    weatherCode: number;
    conditionLabel: string;
    category: WeatherConditionCategory;
    observedAt: string;
  } | null;
  daily: WeatherDailyForecast[];
  requestedRange: {
    startDate: string | null;
    endDate: string | null;
    datesWithinForecastWindow: number;
    hasDatesOutsideForecastWindow: boolean;
    note: string | null;
  };
  cached: boolean;
}

export interface RoadRouteGeometry {
  status: "ok" | "fallback";
  routeType: "osrm_road" | "illustrative_sequence";
  provider: "OSRM (OpenStreetMap)";
  distanceKm: number | null;
  durationMins: number | null;
  isTrafficAware: false;
  coordinates: Array<[number, number]>;
  attribution: string;
  note: string;
  cached: boolean;
}

export interface DiscoveryTransportItem {
  id: string;
  code: string;
  originCity: string;
  originCode?: string | null;
  originTerminal?: string | null;
  arrivalCity?: string | null;
  arrivalCode?: string | null;
  arrivalTerminal?: string | null;
  onwardTransferNote?: string | null;
  originCoords?: { lat: number; lng: number } | null;
  arrivalCoords?: { lat: number; lng: number } | null;
  originAirportName?: string | null;
  arrivalAirportName?: string | null;
  mode: DiscoveryTransportMode;
  carrierName: string;
  departureTime: string;
  durationMins: number;
  pricePerPersonPaise: number;
  isSandbox: true;
  destination: DiscoveryDestinationSummary;
  quote: {
    travelers: number;
    roundTrip: boolean;
    perPersonPaise: number;
    transportSubtotalPaise: number;
    currency: "INR";
    isSandbox: true;
  };
}

export interface DiscoveryHotelListResponse {
  items: DiscoveryHotelItem[];
  totalCount: number;
  catalogCount: number;
  availableAmenities: string[];
  realHotelReferences?: OsmHotelReference[];
  realHotelReferenceNote?: string;
  page: number;
  pageSize: number;
  totalPages: number;
  appliedFilters: {
    q: string | null;
    destination: string | null;
    tier: StayTierCode | null;
    nights: number;
    travelers: number;
    maxNightlyPaise: number | null;
    amenities: string[];
    sort: HotelSortOption;
  };
}

export interface DiscoveryHotelDetail extends DiscoveryHotelItem {
  alternatives: DiscoveryHotelItem[];
  exclusions: string[];
}

export interface DiscoveryTransportListResponse {
  items: DiscoveryTransportItem[];
  totalCount: number;
  catalogCount: number;
  availableOrigins: string[];
  modeCounts: Record<DiscoveryTransportMode, number>;
  page: number;
  pageSize: number;
  totalPages: number;
  appliedFilters: {
    q: string | null;
    destination: string | null;
    origin: string | null;
    mode: DiscoveryTransportMode | null;
    roundTrip: boolean;
    travelers: number;
    maxPricePaise: number | null;
    sort: TransportSortOption;
  };
}

export interface DiscoveryTransportDetail extends DiscoveryTransportItem {
  alternatives: DiscoveryTransportItem[];
  exclusions: string[];
}

export interface DiscoveryQuoteResponse {
  currency: "INR";
  isSandbox: true;
  nights: number;
  rooms: number;
  travelers: number;
  roundTrip: boolean;
  hotel: DiscoveryHotelItem | null;
  transport: DiscoveryTransportItem | null;
  staySubtotalPaise: number;
  transportSubtotalPaise: number;
  estStayTravelPaise: number;
  perPersonPaise: number;
  exclusions: string[];
}

async function readDiscoveryError(res: Response, fallback: string): Promise<string> {
  try {
    const json = (await res.json()) as {
      error?: { message?: string };
      message?: string;
    };
    return json.error?.message ?? json.message ?? fallback;
  } catch {
    return fallback;
  }
}

export async function fetchDiscoveryHotelsBff(
  params: {
    q?: string;
    destination?: string;
    tier?: StayTierCode | "";
    checkIn?: string;
    checkOut?: string;
    nights?: number;
    travelers?: number;
    maxNightlyPaise?: number | null;
    amenities?: string[];
    sort?: HotelSortOption;
    page?: number;
    pageSize?: number;
  },
  signal?: AbortSignal
): Promise<DiscoveryHotelListResponse> {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set("q", params.q.trim());
  if (params.destination?.trim()) qs.set("destination", params.destination.trim());
  if (params.tier) qs.set("tier", params.tier);
  if (params.checkIn && params.checkOut) {
    qs.set("checkIn", params.checkIn);
    qs.set("checkOut", params.checkOut);
  } else if (params.nights) {
    qs.set("nights", String(params.nights));
  }
  if (params.travelers) qs.set("travelers", String(params.travelers));
  if (params.maxNightlyPaise) qs.set("maxNightlyPaise", String(params.maxNightlyPaise));
  if (params.amenities && params.amenities.length > 0) {
    qs.set("amenities", params.amenities.join(","));
  }
  if (params.sort) qs.set("sort", params.sort);
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));

  const res = await fetch(`/api/bff/discovery/hotels?${qs.toString()}`, {
    method: "GET",
    cache: "no-store",
    signal,
  });
  if (!res.ok) {
    throw new Error(await readDiscoveryError(res, "Unable to load sandbox stays."));
  }
  return (await res.json()) as DiscoveryHotelListResponse;
}

export async function fetchDiscoveryHotelDetailBff(
  idOrCode: string,
  opts: { nights: number; travelers: number },
  signal?: AbortSignal
): Promise<DiscoveryHotelDetail> {
  const qs = new URLSearchParams({
    nights: String(opts.nights),
    travelers: String(opts.travelers),
  });
  const res = await fetch(
    `/api/bff/discovery/hotels/${encodeURIComponent(idOrCode)}?${qs.toString()}`,
    { method: "GET", cache: "no-store", signal }
  );
  if (!res.ok) {
    throw new Error(await readDiscoveryError(res, "Unable to load stay details."));
  }
  const data = (await res.json()) as { hotel: DiscoveryHotelDetail };
  return data.hotel;
}

export async function fetchDiscoveryTransportsBff(
  params: {
    q?: string;
    destination?: string;
    origin?: string;
    mode?: DiscoveryTransportMode;
    roundTrip?: boolean;
    travelers?: number;
    maxPricePaise?: number | null;
    sort?: TransportSortOption;
    page?: number;
    pageSize?: number;
  },
  signal?: AbortSignal
): Promise<DiscoveryTransportListResponse> {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set("q", params.q.trim());
  if (params.destination?.trim()) qs.set("destination", params.destination.trim());
  if (params.origin?.trim()) qs.set("origin", params.origin.trim());
  if (params.mode) qs.set("mode", params.mode);
  qs.set("roundTrip", params.roundTrip ? "true" : "false");
  if (params.travelers) qs.set("travelers", String(params.travelers));
  if (params.maxPricePaise) qs.set("maxPricePaise", String(params.maxPricePaise));
  if (params.sort) qs.set("sort", params.sort);
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));

  const res = await fetch(`/api/bff/discovery/transport?${qs.toString()}`, {
    method: "GET",
    cache: "no-store",
    signal,
  });
  if (!res.ok) {
    throw new Error(
      await readDiscoveryError(res, "Unable to load sandbox transport options.")
    );
  }
  return (await res.json()) as DiscoveryTransportListResponse;
}

export async function fetchDiscoveryTransportDetailBff(
  idOrCode: string,
  opts: { travelers: number; roundTrip: boolean },
  signal?: AbortSignal
): Promise<DiscoveryTransportDetail> {
  const qs = new URLSearchParams({
    travelers: String(opts.travelers),
    roundTrip: opts.roundTrip ? "true" : "false",
  });
  const res = await fetch(
    `/api/bff/discovery/transport/${encodeURIComponent(idOrCode)}?${qs.toString()}`,
    { method: "GET", cache: "no-store", signal }
  );
  if (!res.ok) {
    throw new Error(
      await readDiscoveryError(res, "Unable to load transport route details.")
    );
  }
  const data = (await res.json()) as { transport: DiscoveryTransportDetail };
  return data.transport;
}

export async function computeDiscoveryQuoteBff(
  payload: {
    hotelId?: string;
    transportId?: string;
    nights: number;
    travelers: number;
    roundTrip: boolean;
  },
  signal?: AbortSignal
): Promise<DiscoveryQuoteResponse> {
  const res = await bffFetch("/discovery/quote", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    throw new Error(await readDiscoveryError(res, "Unable to calculate trip quote."));
  }
  const data = (await res.json()) as { quote: DiscoveryQuoteResponse };
  return data.quote;
}

export function formatTransportDuration(durationMins: number): string {
  const hrs = Math.floor(durationMins / 60);
  const mins = durationMins % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return `${hrs} hr`;
  return `${hrs} hr ${mins} min`;
}

export function formatStayTierLabel(tier: StayTierCode): string {
  switch (tier) {
    case "BUDGET":
      return "Budget";
    case "COMFORT":
      return "Comfort";
    case "BALANCED":
    default:
      return "Balanced";
  }
}

export function formatTransportModeLabel(mode: DiscoveryTransportMode): string {
  switch (mode) {
    case "FLIGHT":
      return "Flight";
    case "TRAIN":
      return "Train";
    case "BUS":
      return "Bus";
  }
}

export async function fetchDestinationWeatherBff(
  slug: string,
  opts?: { startDate?: string; endDate?: string },
  signal?: AbortSignal
): Promise<DestinationWeather> {
  const qs = new URLSearchParams({ slug });
  if (opts?.startDate) qs.set("startDate", opts.startDate);
  if (opts?.endDate) qs.set("endDate", opts.endDate);
  const res = await fetch(`/api/bff/discovery/weather?${qs.toString()}`, {
    method: "GET",
    cache: "no-store",
    signal,
  });
  if (!res.ok) {
    throw new Error(
      await readDiscoveryError(res, "Live weather forecast could not be loaded.")
    );
  }
  const data = (await res.json()) as { weather: DestinationWeather };
  return data.weather;
}

export async function fetchRoadRouteGeometryBff(
  payload: {
    destinationSlug?: string;
    mode?: "ROAD" | "CAR" | "BUS" | "WALK";
    waypoints: Array<{ lat: number; lng: number; label?: string }>;
  },
  signal?: AbortSignal
): Promise<RoadRouteGeometry> {
  const res = await bffFetch("/discovery/route-geometry", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    throw new Error(await readDiscoveryError(res, "Unable to resolve road route."));
  }
  const data = (await res.json()) as { route: RoadRouteGeometry };
  return data.route;
}
