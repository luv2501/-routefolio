import { bffFetch } from "@/lib/api-client";
import { readApiError } from "@/lib/auth/types";
import type {
  BestMonthCode,
  DestinationCategoryCode,
  DestinationDetail,
  DestinationListItem,
  IndiaRegionCode,
} from "@/lib/destinations-api";

export type StayTierCode = "BUDGET" | "BALANCED" | "COMFORT";
export type PlannerTransportMode = "ANY" | "FLIGHT" | "TRAIN" | "BUS";
export type TripPaceCode = "RELAXED" | "BALANCED" | "FAST";
export type StopTimeSlot = "Morning" | "Afternoon" | "Evening";

export type PlannerAiProviderName =
  | "gemini"
  | "groq"
  | "openrouter"
  | "deterministic";

export interface PlannerAiMeta {
  provider: PlannerAiProviderName;
  model: string;
  cached: boolean;
  cacheScope: "actor" | "public";
  fallbackUsed: boolean;
  degradedReason: string | null;
  consentApplied: boolean;
  quotaRemaining: {
    actorDaily: number;
    globalDaily: number;
  } | null;
}

export interface PlannerStatusDto {
  activePrimaryProvider: string;
  activeModel?: string;
  fallbackProvider: string;
  liveAiAvailable?: boolean;
  configuredProviders?: PlannerAiProviderName[];
  geminiConfigured: boolean;
  groqConfigured?: boolean;
  openrouterConfigured?: boolean;
  geminiModel: string;
  freeTierOnly: true;
  quotas: {
    actorRpm: number;
    actorDaily: number;
    globalRpm: number;
    globalDaily: number;
  };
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

export interface BudgetMatchRecommendation {
  destination: DestinationListItem;
  estimate: BudgetEstimateBreakdown;
  withinBudget: boolean;
  budgetDeltaPaise: number;
  whyRecommended: string;
  highlights: string[];
}

export interface BudgetMatchResponse {
  originCity: string;
  budgetPaise: number;
  nights: number;
  travelersCount: number;
  withinBudgetCount: number;
  recommendations: BudgetMatchRecommendation[];
  aiMeta: PlannerAiMeta;
}

export interface PlannedDayStop {
  sortOrder: number;
  timeSlot: StopTimeSlot;
  curatedSpotSlug: string | null;
  title: string;
  notes: string;
  lat: number | null;
  lng: number | null;
  isAiGenerated: boolean;
  isUnverified?: boolean;
}

export interface PlannedDay {
  dayNumber: number;
  tripDate: string;
  theme: string;
  stops: PlannedDayStop[];
}

export interface GeneratePlanResponse {
  persisted: false;
  requiresUserApproval: true;
  destination: DestinationListItem;
  originCity: string;
  startDate: string;
  endDate: string;
  nights: number;
  travelersCount: number;
  planningMode: "DESTINATION_FIRST";
  budgetBreakdown: BudgetEstimateBreakdown;
  recommendationReason: string;
  days: PlannedDay[];
  aiMeta: PlannerAiMeta;
}

export interface CopilotPatchResponse {
  applied: false;
  requiresUserApproval: true;
  hasChanges?: boolean;
  destinationSlug: string;
  summary: string;
  changeNotes: string[];
  proposedDays: PlannedDay[];
  aiMeta: PlannerAiMeta;
}

export async function fetchPlannerStatus(
  signal?: AbortSignal
): Promise<PlannerStatusDto> {
  const res = await bffFetch("/planner/status", { method: "GET", signal });
  if (!res.ok) {
    const err = await readApiError(res, "Could not load planner status.");
    throw new Error(err.message);
  }
  return (await res.json()) as PlannerStatusDto;
}

export async function matchDestinationsByBudgetBff(
  payload: {
    originCity: string;
    budgetPaise: number;
    nights: number;
    travelersCount: number;
    month?: BestMonthCode;
    category?: DestinationCategoryCode;
    region?: IndiaRegionCode;
    stayTier?: StayTierCode;
    transportMode?: PlannerTransportMode;
    maxResults?: number;
  },
  signal?: AbortSignal
): Promise<BudgetMatchResponse> {
  const res = await bffFetch("/planner/budget-match", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    const err = await readApiError(res, "Could not find budget-matched destinations.");
    throw new Error(err.message);
  }
  return (await res.json()) as BudgetMatchResponse;
}

export async function generateTripPlanBff(
  payload: {
    destinationSlug: string;
    originCity: string;
    startDate: string;
    endDate: string;
    travelersCount: number;
    budgetPaise?: number;
    stayTier?: StayTierCode;
    transportMode?: PlannerTransportMode;
    pace?: TripPaceCode;
    hotelId?: string;
    transportId?: string;
  },
  signal?: AbortSignal
): Promise<GeneratePlanResponse> {
  const res = await bffFetch("/planner/generate", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    const err = await readApiError(res, "Could not generate day-wise trip plan.");
    throw new Error(err.message);
  }
  return (await res.json()) as GeneratePlanResponse;
}

export async function requestCopilotSuggestionBff(
  payload: {
    destinationSlug: string;
    originCity: string;
    startDate?: string;
    nights: number;
    travelersCount: number;
    instruction: string;
    stayTier?: StayTierCode;
    transportMode?: PlannerTransportMode;
    pace?: TripPaceCode;
    currentDays: Array<{
      dayNumber: number;
      theme: string;
      stops: Array<{
        timeSlot: StopTimeSlot;
        curatedSpotSlug: string | null;
        title: string;
        notes: string;
      }>;
    }>;
  },
  signal?: AbortSignal
): Promise<CopilotPatchResponse> {
  const res = await bffFetch("/planner/copilot", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    const err = await readApiError(res, "Copilot could not prepare a suggestion.");
    throw new Error(err.message);
  }
  return (await res.json()) as CopilotPatchResponse;
}

export async function fetchDestinationSpotsDetailBff(
  slug: string,
  signal?: AbortSignal
): Promise<DestinationDetail | null> {
  try {
    const res = await bffFetch(`/destinations/${encodeURIComponent(slug)}`, {
      method: "GET",
      signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { destination?: DestinationDetail };
    return data.destination ?? null;
  } catch {
    return null;
  }
}
