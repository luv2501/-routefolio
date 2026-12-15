import type { DestinationListItemDto } from "../destinations/destinations.service.js";
import type { PlannerTransportMode, StayTierCode } from "./planner.schema.js";

export interface PlannerHotelCandidate {
  id: string;
  code: string;
  name: string;
  tier: StayTierCode;
  locality: string;
  pricePerNightPaise: number;
  amenities: string[];
  isSandbox: boolean;
}

export interface PlannerTransportCandidate {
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
}

export interface BudgetEstimateBreakdown {
  currency: "INR";
  budgetScope: "STAY_AND_INTERCITY_TRANSIT_ONLY";
  isSandbox: true;
  stayTier: StayTierCode;
  rooms: number;
  nights: number;
  travelersCount: number;
  staySubtotalPaise: number;
  transportSubtotalPaise: number;
  estStayTravelPaise: number;
  perPersonPaise: number;
  originMatch: "exact_origin" | "nearest_hub_fallback" | "catalog_benchmark";
  sampleHotel: {
    id: string | null;
    code: string | null;
    name: string;
    tier: StayTierCode;
    pricePerNightPaise: number;
    isSandbox: true;
  };
  sampleTransport: {
    id: string | null;
    code: string | null;
    originCity: string;
    originCode: string | null;
    originTerminal: string | null;
    arrivalCity: string | null;
    arrivalCode: string | null;
    arrivalTerminal: string | null;
    onwardTransferNote: string | null;
    mode: "FLIGHT" | "TRAIN" | "BUS";
    carrierName: string;
    oneWayPerPersonPaise: number;
    roundTripPerPersonPaise: number;
    isSandbox: true;
  };
  exclusions: string[];
}

export const STAY_TRAVEL_EXCLUSIONS: readonly string[] = [
  "Daily meals, cafes, and personal dining",
  "Local cabs, ferries, guides, and monument entry tickets",
  "Shopping and personal expenses",
];

function selectTierOrder(stayTier: StayTierCode): StayTierCode[] {
  switch (stayTier) {
    case "BUDGET":
      return ["BUDGET", "BALANCED", "COMFORT"];
    case "COMFORT":
      return ["COMFORT", "BALANCED", "BUDGET"];
    case "BALANCED":
    default:
      return ["BALANCED", "BUDGET", "COMFORT"];
  }
}

function selectBenchmarkTotalPaise(
  dest: Pick<
    DestinationListItemDto,
    "budgetLowPaise" | "budgetMidPaise" | "budgetComfortPaise"
  >,
  stayTier: StayTierCode
): number {
  switch (stayTier) {
    case "BUDGET":
      return dest.budgetLowPaise;
    case "COMFORT":
      return dest.budgetComfortPaise;
    case "BALANCED":
    default:
      return dest.budgetMidPaise;
  }
}

function normalizeCityName(city: string): string {
  return city.trim().toLowerCase();
}

function pickBestTransport(
  transports: PlannerTransportCandidate[],
  originCity: string,
  preferredMode: PlannerTransportMode,
  stayTier: StayTierCode
): {
  candidate: PlannerTransportCandidate | null;
  originMatch: "exact_origin" | "nearest_hub_fallback" | "catalog_benchmark";
} {
  if (transports.length === 0) {
    return { candidate: null, originMatch: "catalog_benchmark" };
  }

  const normalizedOrigin = normalizeCityName(originCity);
  const exactOriginMatches = transports.filter(
    (t) => normalizeCityName(t.originCity) === normalizedOrigin
  );
  const pool = exactOriginMatches.length > 0 ? exactOriginMatches : transports;
  const originMatch: "exact_origin" | "nearest_hub_fallback" =
    exactOriginMatches.length > 0 ? "exact_origin" : "nearest_hub_fallback";

  if (preferredMode !== "ANY") {
    const modeFiltered = pool.filter((t) => t.mode === preferredMode);
    if (modeFiltered.length > 0) {
      const sorted = [...modeFiltered].sort(
        (a, b) => a.pricePerPersonPaise - b.pricePerPersonPaise
      );
      return { candidate: sorted[0]!, originMatch };
    }
  }

  const sortedByPrice = [...pool].sort(
    (a, b) => a.pricePerPersonPaise - b.pricePerPersonPaise
  );

  if (stayTier === "BUDGET") {
    return { candidate: sortedByPrice[0]!, originMatch };
  }

  if (stayTier === "COMFORT") {
    const flight = sortedByPrice.find((t) => t.mode === "FLIGHT");
    if (flight) return { candidate: flight, originMatch };
    return { candidate: sortedByPrice[sortedByPrice.length - 1]!, originMatch };
  }

  const train = sortedByPrice.find((t) => t.mode === "TRAIN");
  if (train) return { candidate: train, originMatch };
  return { candidate: sortedByPrice[0]!, originMatch };
}

/**
 * Estimates Stay + Intercity Transit totals strictly in integer paise using seeded
 * PostgreSQL sandbox inventory, falling back honestly to destination benchmark bands
 * only if no active inventory row is available.
 */
export function computeStayAndTravelEstimate(params: {
  destination: Pick<
    DestinationListItemDto,
    | "name"
    | "nearestHubCity"
    | "idealNightsMin"
    | "budgetLowPaise"
    | "budgetMidPaise"
    | "budgetComfortPaise"
  >;
  hotels: PlannerHotelCandidate[];
  transports: PlannerTransportCandidate[];
  originCity: string;
  nights: number;
  travelersCount: number;
  stayTier: StayTierCode;
  transportMode: PlannerTransportMode;
  selectedHotelId?: string | null;
  selectedTransportId?: string | null;
}): BudgetEstimateBreakdown {
  const {
    destination,
    hotels,
    transports,
    originCity,
    nights,
    travelersCount,
    stayTier,
    transportMode,
    selectedHotelId,
    selectedTransportId,
  } = params;

  const rooms = Math.max(1, Math.ceil(travelersCount / 2));

  let selectedHotel: PlannerHotelCandidate | null = selectedHotelId
    ? (hotels.find((h) => h.id === selectedHotelId) ?? null)
    : null;
  if (!selectedHotel) {
    for (const tierCandidate of selectTierOrder(stayTier)) {
      const matches = hotels
        .filter((h) => h.tier === tierCandidate)
        .sort((a, b) => a.pricePerNightPaise - b.pricePerNightPaise);
      if (matches[0]) {
        selectedHotel = matches[0];
        break;
      }
    }
  }

  const benchmarkTotalPaise = selectBenchmarkTotalPaise(destination, stayTier);
  const benchmarkNights = Math.max(1, destination.idealNightsMin || 3);

  let staySubtotalPaise: number;
  let sampleHotel: BudgetEstimateBreakdown["sampleHotel"];

  if (selectedHotel) {
    staySubtotalPaise = selectedHotel.pricePerNightPaise * nights * rooms;
    sampleHotel = {
      id: selectedHotel.id,
      code: selectedHotel.code,
      name: selectedHotel.name,
      tier: selectedHotel.tier,
      pricePerNightPaise: selectedHotel.pricePerNightPaise,
      isSandbox: true,
    };
  } else {
    const fallbackPerNightPaise = Math.max(
      100_000,
      Math.round((benchmarkTotalPaise * 0.6) / benchmarkNights)
    );
    staySubtotalPaise = fallbackPerNightPaise * nights * rooms;
    sampleHotel = {
      id: null,
      code: null,
      name: `${destination.name} ${stayTier.toLowerCase()} stay benchmark`,
      tier: stayTier,
      pricePerNightPaise: fallbackPerNightPaise,
      isSandbox: true,
    };
  }

  const matchedExplicitTransport = selectedTransportId
    ? (transports.find((t) => t.id === selectedTransportId) ?? null)
    : null;
  const pickedTransport = matchedExplicitTransport
    ? {
        candidate: matchedExplicitTransport,
        originMatch:
          normalizeCityName(matchedExplicitTransport.originCity) ===
          normalizeCityName(originCity)
            ? ("exact_origin" as const)
            : ("nearest_hub_fallback" as const),
      }
    : pickBestTransport(transports, originCity, transportMode, stayTier);

  let transportSubtotalPaise: number;
  let sampleTransport: BudgetEstimateBreakdown["sampleTransport"];
  let originMatch = pickedTransport.originMatch;

  if (pickedTransport.candidate) {
    const oneWayPerPersonPaise = pickedTransport.candidate.pricePerPersonPaise;
    const roundTripPerPersonPaise = oneWayPerPersonPaise * 2;
    transportSubtotalPaise = roundTripPerPersonPaise * travelersCount;
    sampleTransport = {
      id: pickedTransport.candidate.id,
      code: pickedTransport.candidate.code,
      originCity: pickedTransport.candidate.originCity,
      originCode: pickedTransport.candidate.originCode ?? null,
      originTerminal: pickedTransport.candidate.originTerminal ?? null,
      arrivalCity: pickedTransport.candidate.arrivalCity ?? null,
      arrivalCode: pickedTransport.candidate.arrivalCode ?? null,
      arrivalTerminal: pickedTransport.candidate.arrivalTerminal ?? null,
      onwardTransferNote: pickedTransport.candidate.onwardTransferNote ?? null,
      mode: pickedTransport.candidate.mode,
      carrierName: pickedTransport.candidate.carrierName,
      oneWayPerPersonPaise,
      roundTripPerPersonPaise,
      isSandbox: true,
    };
  } else {
    originMatch = "catalog_benchmark";
    const roundTripPerPersonPaise = Math.max(
      120_000,
      Math.round((benchmarkTotalPaise * 0.4) / 2)
    );
    const oneWayPerPersonPaise = Math.round(roundTripPerPersonPaise / 2);
    transportSubtotalPaise = roundTripPerPersonPaise * travelersCount;
    sampleTransport = {
      id: null,
      code: null,
      originCity: destination.nearestHubCity,
      originCode: null,
      originTerminal: null,
      arrivalCity: destination.name,
      arrivalCode: null,
      arrivalTerminal: null,
      onwardTransferNote: null,
      mode: transportMode === "ANY" ? "TRAIN" : transportMode,
      carrierName: "Intercity Hub Benchmark",
      oneWayPerPersonPaise,
      roundTripPerPersonPaise,
      isSandbox: true,
    };
  }

  const estStayTravelPaise = staySubtotalPaise + transportSubtotalPaise;
  const perPersonPaise = Math.round(estStayTravelPaise / travelersCount);

  return {
    currency: "INR",
    budgetScope: "STAY_AND_INTERCITY_TRANSIT_ONLY",
    isSandbox: true,
    stayTier,
    rooms,
    nights,
    travelersCount,
    staySubtotalPaise,
    transportSubtotalPaise,
    estStayTravelPaise,
    perPersonPaise,
    originMatch,
    sampleHotel,
    sampleTransport,
    exclusions: [...STAY_TRAVEL_EXCLUSIONS],
  };
}
