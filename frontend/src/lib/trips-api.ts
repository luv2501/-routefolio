import { bffFetch } from "@/lib/api-client";
import { readApiError } from "@/lib/auth/types";
import type { DestinationCuratedSpot } from "@/lib/destinations-api";
import type {
  BudgetEstimateBreakdown,
  PlannedDay,
  PlannerAiMeta,
  PlannerTransportMode,
  StayTierCode,
  StopTimeSlot,
  TripPaceCode,
} from "@/lib/planner-api";

export interface SavedTripSummary {
  id: string;
  title: string;
  destination: {
    id: string;
    slug: string;
    name: string;
    state: string;
    region: string;
    category: string;
    imageUrl: string;
  };
  originCity: string;
  startDate: string;
  endDate: string;
  nights: number;
  travelersCount: number;
  planningMode: "DESTINATION_FIRST" | "BUDGET_FIRST";
  selectedHotelId: string | null;
  selectedTransportId: string | null;
  estStayTravelPaise: number;
  recommendationReason: string | null;
  dayCount: number;
  stopCount: number;
  hasPendingSuggestion: boolean;
  activeShareToken: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SavedTripStop {
  id: string;
  sortOrder: number;
  timeSlot: StopTimeSlot;
  title: string;
  notes: string | null;
  lat: number | null;
  lng: number | null;
  isAiGenerated: boolean;
}

export interface SavedTripDay {
  id: string;
  dayNumber: number;
  tripDate: string;
  stops: SavedTripStop[];
}

export interface PendingTripPatch {
  hasChanges?: boolean;
  summary: string;
  changeNotes: string[];
  proposedDays: PlannedDay[];
  aiMeta: PlannerAiMeta;
  createdAt: string;
}

export interface SavedTripDetail {
  id: string;
  title: string;
  destination: {
    id: string;
    slug: string;
    name: string;
    state: string;
    region: string;
    category: string;
    summary: string;
    bestMonths: string[];
    nearestHubCity: string;
    lat: number;
    lng: number;
    imageUrl: string;
  };
  originCity: string;
  startDate: string;
  endDate: string;
  nights: number;
  travelersCount: number;
  planningMode: "DESTINATION_FIRST" | "BUDGET_FIRST";
  selectedHotelId: string | null;
  selectedTransportId: string | null;
  estStayTravelPaise: number;
  recommendationReason: string | null;
  budgetBreakdown: BudgetEstimateBreakdown;
  curatedSpots: DestinationCuratedSpot[];
  pendingAiPatch: PendingTripPatch | null;
  activeShareToken: string | null;
  days: SavedTripDay[];
  createdAt: string;
  updatedAt: string;
}

export interface SharedTripSnapshot {
  title: string;
  destination: {
    slug: string;
    name: string;
    state: string;
    region: string;
    category: string;
    summary: string;
    lat: number;
    lng: number;
    imageUrl: string;
  };
  startDate: string;
  endDate: string;
  nights: number;
  travelersCount: number;
  estStayTravelPaise: number;
  recommendationReason: string | null;
  days: Array<{
    dayNumber: number;
    tripDate: string;
    stops: Array<{
      sortOrder: number;
      timeSlot: StopTimeSlot;
      title: string;
      notes: string | null;
      lat: number | null;
      lng: number | null;
      isAiGenerated: boolean;
    }>;
  }>;
  privacyNotice: string;
}

export interface TripDayStopInput {
  sortOrder?: number;
  timeSlot: StopTimeSlot;
  title: string;
  notes?: string | null;
  lat?: number | null;
  lng?: number | null;
  isAiGenerated?: boolean;
}

export interface TripDayInput {
  dayNumber: number;
  stops: TripDayStopInput[];
}

export async function listOwnedTripsBff(
  signal?: AbortSignal
): Promise<SavedTripSummary[]> {
  const res = await bffFetch("/trips", { method: "GET", signal });
  if (!res.ok) {
    const err = await readApiError(res, "Could not load your saved trips.");
    throw new Error(err.message);
  }
  const data = (await res.json()) as { trips: SavedTripSummary[] };
  return data.trips ?? [];
}

export async function createOwnedTripBff(payload: {
  destinationSlug: string;
  title?: string;
  originCity: string;
  startDate: string;
  endDate: string;
  travelersCount: number;
  planningMode: "DESTINATION_FIRST" | "BUDGET_FIRST";
  stayTier?: StayTierCode;
  transportMode?: PlannerTransportMode;
  selectedHotelId?: string | null;
  selectedTransportId?: string | null;
  recommendationReason?: string | null;
  days: TripDayInput[];
}): Promise<SavedTripDetail> {
  const res = await bffFetch("/trips", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await readApiError(res, "Could not save this trip plan.");
    throw new Error(err.message);
  }
  const data = (await res.json()) as { trip: SavedTripDetail };
  return data.trip;
}

export async function getOwnedTripByIdBff(
  tripId: string,
  signal?: AbortSignal
): Promise<SavedTripDetail> {
  const res = await bffFetch(`/trips/${encodeURIComponent(tripId)}`, {
    method: "GET",
    signal,
  });
  if (!res.ok) {
    const err = await readApiError(res, "Could not open this saved trip.");
    throw new Error(err.message);
  }
  const data = (await res.json()) as { trip: SavedTripDetail };
  return data.trip;
}

export async function updateOwnedTripBff(
  tripId: string,
  payload: {
    title?: string | null;
    originCity?: string;
    startDate?: string;
    endDate?: string;
    travelersCount?: number;
    stayTier?: StayTierCode;
    transportMode?: PlannerTransportMode;
    selectedHotelId?: string | null;
    selectedTransportId?: string | null;
    recommendationReason?: string | null;
    days?: TripDayInput[];
  }
): Promise<SavedTripDetail> {
  const res = await bffFetch(`/trips/${encodeURIComponent(tripId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await readApiError(res, "Could not save your changes.");
    throw new Error(err.message);
  }
  const data = (await res.json()) as { trip: SavedTripDetail };
  return data.trip;
}

export async function deleteOwnedTripBff(tripId: string): Promise<void> {
  const res = await bffFetch(`/trips/${encodeURIComponent(tripId)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await readApiError(res, "Could not delete this trip.");
    throw new Error(err.message);
  }
}

export async function suggestTripAiPatchBff(
  tripId: string,
  payload: {
    instruction: string;
    stayTier?: StayTierCode;
    transportMode?: PlannerTransportMode;
    pace?: TripPaceCode;
  }
): Promise<PendingTripPatch> {
  const res = await bffFetch(`/trips/${encodeURIComponent(tripId)}/ai-suggest`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await readApiError(res, "Could not prepare a suggestion.");
    throw new Error(err.message);
  }
  const data = (await res.json()) as { pendingAiPatch: PendingTripPatch };
  return data.pendingAiPatch;
}

export async function applyTripAiPatchBff(
  tripId: string,
  approve: boolean
): Promise<SavedTripDetail> {
  const res = await bffFetch(`/trips/${encodeURIComponent(tripId)}/apply-suggestion`, {
    method: "POST",
    body: JSON.stringify({ approve }),
  });
  if (!res.ok) {
    const err = await readApiError(res, "Could not apply that suggestion.");
    throw new Error(err.message);
  }
  const data = (await res.json()) as { trip: SavedTripDetail };
  return data.trip;
}

export async function createTripShareBff(
  tripId: string
): Promise<{ shareToken: string; createdAt: string }> {
  const res = await bffFetch(`/trips/${encodeURIComponent(tripId)}/share`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    const err = await readApiError(res, "Could not create a share link.");
    throw new Error(err.message);
  }
  return (await res.json()) as { shareToken: string; createdAt: string };
}

export async function revokeTripShareBff(tripId: string): Promise<void> {
  const res = await bffFetch(`/trips/${encodeURIComponent(tripId)}/share`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const err = await readApiError(res, "Could not revoke the share link.");
    throw new Error(err.message);
  }
}

export async function fetchSharedTripBff(
  shareToken: string,
  signal?: AbortSignal
): Promise<SharedTripSnapshot> {
  const res = await bffFetch(`/shared/${encodeURIComponent(shareToken)}`, {
    method: "GET",
    signal,
  });
  if (!res.ok) {
    const err = await readApiError(
      res,
      "This shared trip link is invalid or has been revoked."
    );
    throw new Error(err.message);
  }
  const data = (await res.json()) as { snapshot: SharedTripSnapshot };
  return data.snapshot;
}
