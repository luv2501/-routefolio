import crypto from "node:crypto";
import { Prisma } from "../../generated/prisma/client.js";
import type { AuthContext } from "../../middlewares/auth.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { assertNonShowcaseActorId, scopeOwnedTripWhere } from "../../shared/ownership.js";
import { getPrisma } from "../../shared/prisma.js";
import type { DestinationCuratedSpotDto } from "../destinations/destinations.service.js";
import {
  computeStayAndTravelEstimate,
  type BudgetEstimateBreakdown,
  type PlannerHotelCandidate,
  type PlannerTransportCandidate,
} from "../planner/planner.estimator.js";
import { computeDateDiffNights, type StopTimeSlot } from "../planner/planner.schema.js";
import {
  suggestCopilotPatch,
  type CopilotPatchResponseDto,
  type PlannedDayDto,
} from "../planner/planner.service.js";
import { getActorPreferences } from "../preferences/preferences.service.js";
import type {
  CreateTripInput,
  TripCopilotSuggestInput,
  UpdateTripInput,
} from "./trips.schema.js";

export interface SavedTripSummaryDto {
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

export interface SavedTripStopDto {
  id: string;
  sortOrder: number;
  timeSlot: StopTimeSlot;
  title: string;
  notes: string | null;
  lat: number | null;
  lng: number | null;
  isAiGenerated: boolean;
}

export interface SavedTripDayDto {
  id: string;
  dayNumber: number;
  tripDate: string;
  stops: SavedTripStopDto[];
}

export interface PendingTripPatchDto {
  hasChanges?: boolean;
  summary: string;
  changeNotes: string[];
  proposedDays: PlannedDayDto[];
  aiMeta: CopilotPatchResponseDto["aiMeta"];
  createdAt: string;
}

export interface SavedTripDetailDto {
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
  curatedSpots: DestinationCuratedSpotDto[];
  pendingAiPatch: PendingTripPatchDto | null;
  activeShareToken: string | null;
  days: SavedTripDayDto[];
  createdAt: string;
  updatedAt: string;
}

export interface SharedTripSnapshotDto {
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
      timeSlot: string;
      title: string;
      notes: string | null;
      lat: number | null;
      lng: number | null;
      isAiGenerated: boolean;
    }>;
  }>;
  privacyNotice: string;
}

function addUtcDaysDate(startDateIso: string, addDays: number): Date {
  const base = new Date(`${startDateIso}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + addDays);
  return base;
}

function defaultTripTitle(destinationName: string, nights: number): string {
  return `${destinationName} · ${nights}-night trip`;
}

function normalizeTimeSlot(raw: string): StopTimeSlot {
  if (raw === "Afternoon" || raw === "Evening") return raw;
  return "Morning";
}

function parsePendingPatch(raw: unknown): PendingTripPatchDto | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Partial<PendingTripPatchDto>;
  if (
    typeof candidate.summary !== "string" ||
    !Array.isArray(candidate.changeNotes) ||
    !Array.isArray(candidate.proposedDays)
  ) {
    return null;
  }
  return candidate as PendingTripPatchDto;
}

/**
 * Lists all saved trips (including claimed guest drafts) strictly scoped to the caller.
 */
export async function listOwnedTrips(
  auth: AuthContext
): Promise<{ trips: SavedTripSummaryDto[] }> {
  const prisma = getPrisma();
  const ownerWhere = scopeOwnedTripWhere(auth.userId);

  const rows = await prisma.trip.findMany({
    where: ownerWhere,
    orderBy: [{ updatedAt: "desc" }],
    select: {
      id: true,
      title: true,
      originCity: true,
      startDate: true,
      endDate: true,
      nights: true,
      travelersCount: true,
      planningMode: true,
      selectedHotelId: true,
      selectedTransportId: true,
      estStayTravelPaise: true,
      recommendationReason: true,
      pendingAiPatch: true,
      createdAt: true,
      updatedAt: true,
      destination: {
        select: {
          id: true,
          slug: true,
          name: true,
          state: true,
          region: true,
          category: true,
          imageUrl: true,
        },
      },
      days: {
        select: {
          id: true,
          _count: { select: { stops: true } },
        },
      },
      shares: {
        where: { revokedAt: null },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { shareToken: true },
      },
    },
  });

  const trips: SavedTripSummaryDto[] = rows.map((row) => ({
    id: row.id,
    title: row.title || defaultTripTitle(row.destination.name, row.nights),
    destination: row.destination,
    originCity: row.originCity,
    startDate: row.startDate.toISOString().slice(0, 10),
    endDate: row.endDate.toISOString().slice(0, 10),
    nights: row.nights,
    travelersCount: row.travelersCount,
    planningMode: row.planningMode,
    selectedHotelId: row.selectedHotelId,
    selectedTransportId: row.selectedTransportId,
    estStayTravelPaise: row.estStayTravelPaise,
    recommendationReason: row.recommendationReason,
    dayCount: row.days.length,
    stopCount: row.days.reduce((sum, d) => sum + d._count.stops, 0),
    hasPendingSuggestion: Boolean(parsePendingPatch(row.pendingAiPatch)),
    activeShareToken: row.shares[0]?.shareToken ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));

  return { trips };
}

/**
 * Persists a generated or edited trip plan for the authenticated owner with
 * server-authoritative integer-paise Stay + Intercity Transit calculation.
 */
export async function createOwnedTrip(
  auth: AuthContext,
  input: CreateTripInput
): Promise<SavedTripDetailDto> {
  const safeUserId = assertNonShowcaseActorId(auth.userId);
  const prisma = getPrisma();

  const destination = await prisma.destination.findFirst({
    where: { slug: input.destinationSlug, isActive: true },
    select: {
      id: true,
      slug: true,
      name: true,
      state: true,
      region: true,
      category: true,
      summary: true,
      bestMonths: true,
      idealNightsMin: true,
      idealNightsMax: true,
      nearestHubCity: true,
      budgetLowPaise: true,
      budgetMidPaise: true,
      budgetComfortPaise: true,
      lat: true,
      lng: true,
      imageUrl: true,
      sandboxHotels: {
        where: { isActive: true },
        select: {
          id: true,
          code: true,
          name: true,
          tier: true,
          locality: true,
          pricePerNightPaise: true,
          amenities: true,
          isSandbox: true,
        },
      },
      sandboxTransports: {
        where: { isActive: true },
        select: {
          id: true,
          code: true,
          originCity: true,
          originCode: true,
          originTerminal: true,
          arrivalCity: true,
          arrivalCode: true,
          arrivalTerminal: true,
          onwardTransferNote: true,
          mode: true,
          carrierName: true,
          departureTime: true,
          durationMins: true,
          pricePerPersonPaise: true,
          isSandbox: true,
        },
      },
    },
  });

  if (!destination) {
    throw new AppError(
      404,
      "DESTINATION_NOT_FOUND",
      `Destination '${input.destinationSlug}' could not be found.`
    );
  }

  if (
    input.selectedHotelId &&
    !destination.sandboxHotels.some((h) => h.id === input.selectedHotelId)
  ) {
    throw new AppError(
      400,
      "INVALID_INVENTORY_SELECTION",
      "Selected sandbox stay does not belong to this destination or is inactive."
    );
  }
  if (
    input.selectedTransportId &&
    !destination.sandboxTransports.some((t) => t.id === input.selectedTransportId)
  ) {
    throw new AppError(
      400,
      "INVALID_INVENTORY_SELECTION",
      "Selected sandbox transport route does not belong to this destination or is inactive."
    );
  }

  const nights = computeDateDiffNights(input.startDate, input.endDate);
  const prefs = await getActorPreferences(auth);
  const stayTier = input.stayTier ?? (prefs.optInConsent ? prefs.stayTier : "BALANCED");
  const transportMode =
    input.transportMode ?? (prefs.optInConsent ? prefs.transportMode : "ANY");

  const estimate = computeStayAndTravelEstimate({
    destination,
    hotels: destination.sandboxHotels as PlannerHotelCandidate[],
    transports: destination.sandboxTransports as PlannerTransportCandidate[],
    originCity: input.originCity,
    nights,
    travelersCount: input.travelersCount,
    stayTier,
    transportMode,
    selectedHotelId: input.selectedHotelId ?? null,
    selectedTransportId: input.selectedTransportId ?? null,
  });

  const normalizedDays = input.days
    .sort((a, b) => a.dayNumber - b.dayNumber)
    .slice(0, nights + 1)
    .map((day, dayIdx) => ({
      dayNumber: dayIdx + 1,
      tripDate: addUtcDaysDate(input.startDate, dayIdx),
      stops: {
        create: day.stops.map((stop, stopIdx) => ({
          sortOrder: stopIdx + 1,
          timeSlot: stop.timeSlot,
          title: stop.title,
          notes: stop.notes ?? null,
          lat: stop.lat ?? destination.lat,
          lng: stop.lng ?? destination.lng,
          isAiGenerated: Boolean(stop.isAiGenerated),
        })),
      },
    }));

  const created = await prisma.$transaction(async (tx) => {
    return tx.trip.create({
      data: {
        userId: safeUserId,
        destinationId: destination.id,
        title: input.title?.trim() || defaultTripTitle(destination.name, nights),
        originCity: input.originCity,
        startDate: addUtcDaysDate(input.startDate, 0),
        endDate: addUtcDaysDate(input.endDate, 0),
        nights,
        travelersCount: input.travelersCount,
        planningMode: input.planningMode,
        selectedHotelId: estimate.sampleHotel.id,
        selectedTransportId: estimate.sampleTransport.id,
        estStayTravelPaise: estimate.estStayTravelPaise,
        recommendationReason: input.recommendationReason ?? null,
        days: {
          create: normalizedDays,
        },
      },
      select: { id: true },
    });
  });

  return getOwnedTripById(auth, created.id);
}

/**
 * Retrieves an owned saved trip with ordered days, stops, curated attractions,
 * and recalculated Stay + Intercity Transit breakdown. Throws 404 on missing or unowned IDs.
 */
export async function getOwnedTripById(
  auth: AuthContext,
  tripId: string
): Promise<SavedTripDetailDto> {
  const prisma = getPrisma();
  const ownerWhere = scopeOwnedTripWhere(auth.userId);

  const row = await prisma.trip.findFirst({
    where: {
      id: tripId,
      ...ownerWhere,
    },
    select: {
      id: true,
      title: true,
      originCity: true,
      startDate: true,
      endDate: true,
      nights: true,
      travelersCount: true,
      planningMode: true,
      selectedHotelId: true,
      selectedTransportId: true,
      estStayTravelPaise: true,
      recommendationReason: true,
      pendingAiPatch: true,
      createdAt: true,
      updatedAt: true,
      destination: {
        select: {
          id: true,
          slug: true,
          name: true,
          state: true,
          region: true,
          category: true,
          summary: true,
          bestMonths: true,
          idealNightsMin: true,
          idealNightsMax: true,
          nearestHubCity: true,
          budgetLowPaise: true,
          budgetMidPaise: true,
          budgetComfortPaise: true,
          lat: true,
          lng: true,
          imageUrl: true,
          curatedSpots: {
            where: { isActive: true },
            orderBy: { name: "asc" },
            select: {
              id: true,
              slug: true,
              name: true,
              category: true,
              description: true,
              defaultDurationMins: true,
              lat: true,
              lng: true,
              sourceUrl: true,
            },
          },
          sandboxHotels: {
            where: { isActive: true },
            select: {
              id: true,
              code: true,
              name: true,
              tier: true,
              locality: true,
              pricePerNightPaise: true,
              amenities: true,
              isSandbox: true,
            },
          },
          sandboxTransports: {
            where: { isActive: true },
            select: {
              id: true,
              code: true,
              originCity: true,
              originCode: true,
              originTerminal: true,
              arrivalCity: true,
              arrivalCode: true,
              arrivalTerminal: true,
              onwardTransferNote: true,
              mode: true,
              carrierName: true,
              departureTime: true,
              durationMins: true,
              pricePerPersonPaise: true,
              isSandbox: true,
            },
          },
        },
      },
      days: {
        orderBy: { dayNumber: "asc" },
        select: {
          id: true,
          dayNumber: true,
          tripDate: true,
          stops: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              sortOrder: true,
              timeSlot: true,
              title: true,
              notes: true,
              lat: true,
              lng: true,
              isAiGenerated: true,
            },
          },
        },
      },
      shares: {
        where: { revokedAt: null },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { shareToken: true },
      },
    },
  });

  if (!row) {
    throw new AppError(404, "TRIP_NOT_FOUND", "Saved trip plan could not be found.");
  }

  const prefs = await getActorPreferences(auth);
  const stayTier = prefs.optInConsent ? prefs.stayTier : "BALANCED";
  const transportMode = prefs.optInConsent ? prefs.transportMode : "ANY";

  const budgetBreakdown = computeStayAndTravelEstimate({
    destination: row.destination,
    hotels: row.destination.sandboxHotels as PlannerHotelCandidate[],
    transports: row.destination.sandboxTransports as PlannerTransportCandidate[],
    originCity: row.originCity,
    nights: row.nights,
    travelersCount: row.travelersCount,
    stayTier,
    transportMode,
    selectedHotelId: row.selectedHotelId,
    selectedTransportId: row.selectedTransportId,
  });

  return {
    id: row.id,
    title: row.title || defaultTripTitle(row.destination.name, row.nights),
    destination: {
      id: row.destination.id,
      slug: row.destination.slug,
      name: row.destination.name,
      state: row.destination.state,
      region: row.destination.region,
      category: row.destination.category,
      summary: row.destination.summary,
      bestMonths: row.destination.bestMonths,
      nearestHubCity: row.destination.nearestHubCity,
      lat: row.destination.lat,
      lng: row.destination.lng,
      imageUrl: row.destination.imageUrl,
    },
    originCity: row.originCity,
    startDate: row.startDate.toISOString().slice(0, 10),
    endDate: row.endDate.toISOString().slice(0, 10),
    nights: row.nights,
    travelersCount: row.travelersCount,
    planningMode: row.planningMode,
    selectedHotelId: row.selectedHotelId ?? budgetBreakdown.sampleHotel.id,
    selectedTransportId: row.selectedTransportId ?? budgetBreakdown.sampleTransport.id,
    estStayTravelPaise: row.estStayTravelPaise,
    recommendationReason: row.recommendationReason,
    budgetBreakdown,
    curatedSpots: row.destination.curatedSpots,
    pendingAiPatch: parsePendingPatch(row.pendingAiPatch),
    activeShareToken: row.shares[0]?.shareToken ?? null,
    days: row.days.map((d) => ({
      id: d.id,
      dayNumber: d.dayNumber,
      tripDate: d.tripDate.toISOString().slice(0, 10),
      stops: d.stops.map((s) => ({
        id: s.id,
        sortOrder: s.sortOrder,
        timeSlot: normalizeTimeSlot(s.timeSlot),
        title: s.title,
        notes: s.notes,
        lat: s.lat,
        lng: s.lng,
        isAiGenerated: s.isAiGenerated,
        isUnverified: s.lat === null && s.isAiGenerated,
      })),
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Updates title, travel metadata, or manual day/stop edits inside a transaction.
 */
export async function updateOwnedTrip(
  auth: AuthContext,
  tripId: string,
  input: UpdateTripInput
): Promise<SavedTripDetailDto> {
  const prisma = getPrisma();
  const ownerWhere = scopeOwnedTripWhere(auth.userId);

  const existing = await prisma.trip.findFirst({
    where: { id: tripId, ...ownerWhere },
    select: {
      id: true,
      title: true,
      originCity: true,
      startDate: true,
      endDate: true,
      nights: true,
      travelersCount: true,
      selectedHotelId: true,
      selectedTransportId: true,
      estStayTravelPaise: true,
      destination: {
        select: {
          name: true,
          nearestHubCity: true,
          idealNightsMin: true,
          budgetLowPaise: true,
          budgetMidPaise: true,
          budgetComfortPaise: true,
          lat: true,
          lng: true,
          sandboxHotels: {
            where: { isActive: true },
            select: {
              id: true,
              code: true,
              name: true,
              tier: true,
              locality: true,
              pricePerNightPaise: true,
              amenities: true,
              isSandbox: true,
            },
          },
          sandboxTransports: {
            where: { isActive: true },
            select: {
              id: true,
              code: true,
              originCity: true,
              originCode: true,
              originTerminal: true,
              arrivalCity: true,
              arrivalCode: true,
              arrivalTerminal: true,
              onwardTransferNote: true,
              mode: true,
              carrierName: true,
              departureTime: true,
              durationMins: true,
              pricePerPersonPaise: true,
              isSandbox: true,
            },
          },
        },
      },
    },
  });

  if (!existing) {
    throw new AppError(404, "TRIP_NOT_FOUND", "Saved trip plan could not be found.");
  }

  const nextStartIso = input.startDate ?? existing.startDate.toISOString().slice(0, 10);
  const nextEndIso = input.endDate ?? existing.endDate.toISOString().slice(0, 10);
  const nextNights = computeDateDiffNights(nextStartIso, nextEndIso);
  if (nextNights < 1 || nextNights > 14) {
    throw new AppError(
      400,
      "INVALID_TRIP_DATES",
      "Trip endDate must be between 1 and 14 nights after startDate."
    );
  }

  const nextOrigin = input.originCity ?? existing.originCity;
  const nextTravelers = input.travelersCount ?? existing.travelersCount;

  const prefs = await getActorPreferences(auth);
  const stayTier = input.stayTier ?? (prefs.optInConsent ? prefs.stayTier : "BALANCED");
  const transportMode =
    input.transportMode ?? (prefs.optInConsent ? prefs.transportMode : "ANY");

  const nextSelectedHotelId =
    input.selectedHotelId !== undefined
      ? input.selectedHotelId
      : existing.selectedHotelId;
  const nextSelectedTransportId =
    input.selectedTransportId !== undefined
      ? input.selectedTransportId
      : existing.selectedTransportId;

  if (
    nextSelectedHotelId &&
    !existing.destination.sandboxHotels.some((h) => h.id === nextSelectedHotelId)
  ) {
    throw new AppError(
      400,
      "INVALID_INVENTORY_SELECTION",
      "Selected sandbox stay does not belong to this destination or is inactive."
    );
  }
  if (
    nextSelectedTransportId &&
    !existing.destination.sandboxTransports.some((t) => t.id === nextSelectedTransportId)
  ) {
    throw new AppError(
      400,
      "INVALID_INVENTORY_SELECTION",
      "Selected sandbox transport route does not belong to this destination or is inactive."
    );
  }

  const nextEstimate = computeStayAndTravelEstimate({
    destination: existing.destination,
    hotels: existing.destination.sandboxHotels as PlannerHotelCandidate[],
    transports: existing.destination.sandboxTransports as PlannerTransportCandidate[],
    originCity: nextOrigin,
    nights: nextNights,
    travelersCount: nextTravelers,
    stayTier,
    transportMode,
    selectedHotelId: nextSelectedHotelId,
    selectedTransportId: nextSelectedTransportId,
  });

  await prisma.$transaction(async (tx) => {
    const updateData: Prisma.TripUncheckedUpdateInput = {
      originCity: nextOrigin,
      startDate: addUtcDaysDate(nextStartIso, 0),
      endDate: addUtcDaysDate(nextEndIso, 0),
      nights: nextNights,
      travelersCount: nextTravelers,
      selectedHotelId: nextEstimate.sampleHotel.id,
      selectedTransportId: nextEstimate.sampleTransport.id,
      estStayTravelPaise: nextEstimate.estStayTravelPaise,
    };

    if (input.title !== undefined) {
      updateData.title =
        input.title === null || input.title.trim() === ""
          ? defaultTripTitle(existing.destination.name, nextNights)
          : input.title.trim();
    }
    if (input.recommendationReason !== undefined) {
      updateData.recommendationReason = input.recommendationReason;
    }

    if (input.days) {
      updateData.pendingAiPatch = undefined;
      await tx.tripDay.deleteMany({ where: { tripId: existing.id } });
      await tx.trip.update({
        where: { id: existing.id },
        data: {
          ...updateData,
          pendingAiPatch: Prisma.DbNull,
          days: {
            create: input.days
              .sort((a, b) => a.dayNumber - b.dayNumber)
              .slice(0, nextNights + 1)
              .map((day, idx) => ({
                dayNumber: idx + 1,
                tripDate: addUtcDaysDate(nextStartIso, idx),
                stops: {
                  create: day.stops.map((stop, sIdx) => ({
                    sortOrder: sIdx + 1,
                    timeSlot: stop.timeSlot,
                    title: stop.title,
                    notes: stop.notes ?? null,
                    lat: stop.lat ?? existing.destination.lat,
                    lng: stop.lng ?? existing.destination.lng,
                    isAiGenerated: Boolean(stop.isAiGenerated),
                  })),
                },
              })),
          },
        },
      });
      return;
    }

    await tx.trip.update({
      where: { id: existing.id },
      data: updateData,
    });
  });

  return getOwnedTripById(auth, tripId);
}

/**
 * Deletes an owned trip permanently (cascading days, stops, and shares).
 */
export async function deleteOwnedTrip(
  auth: AuthContext,
  tripId: string
): Promise<{ deleted: true; tripId: string }> {
  const prisma = getPrisma();
  const ownerWhere = scopeOwnedTripWhere(auth.userId);

  const deleted = await prisma.trip.deleteMany({
    where: {
      id: tripId,
      ...ownerWhere,
    },
  });

  if (deleted.count === 0) {
    throw new AppError(404, "TRIP_NOT_FOUND", "Saved trip plan could not be found.");
  }

  return { deleted: true, tripId };
}

/**
 * Stores a pending AI Copilot proposal on the owned Trip without modifying active stops.
 */
export async function suggestAiPatchForOwnedTrip(
  auth: AuthContext,
  tripId: string,
  input: TripCopilotSuggestInput
): Promise<PendingTripPatchDto> {
  const prisma = getPrisma();
  const ownerWhere = scopeOwnedTripWhere(auth.userId);

  const trip = await getOwnedTripById(auth, tripId);
  const spotSlugByNormalizedTitle = new Map(
    trip.curatedSpots.map((spot) => [spot.name.trim().toLowerCase(), spot.slug])
  );

  const proposal = await suggestCopilotPatch({
    input: {
      destinationSlug: trip.destination.slug,
      originCity: trip.originCity,
      startDate: trip.startDate,
      nights: trip.nights,
      travelersCount: trip.travelersCount,
      budgetPaise: trip.estStayTravelPaise,
      instruction: input.instruction,
      stayTier: input.stayTier ?? trip.budgetBreakdown.stayTier,
      transportMode: input.transportMode ?? trip.budgetBreakdown.sampleTransport.mode,
      pace: input.pace,
      currentDays: trip.days.map((d) => ({
        dayNumber: d.dayNumber,
        theme: `Day ${d.dayNumber} in ${trip.destination.name}`,
        stops:
          d.stops.length > 0
            ? d.stops.map((s) => {
                const matchedSlug =
                  spotSlugByNormalizedTitle.get(s.title.trim().toLowerCase()) ?? null;
                return {
                  timeSlot: s.timeSlot,
                  curatedSpotSlug: matchedSlug,
                  title: s.title,
                  notes: s.notes || `Explore ${s.title}`,
                  isUnverified: !matchedSlug && s.lat === null && s.isAiGenerated,
                };
              })
            : [
                {
                  timeSlot: "Morning",
                  curatedSpotSlug: null,
                  title: `Explore ${trip.destination.name}`,
                  notes: trip.destination.summary,
                },
              ],
      })),
    },
    startDate: trip.startDate,
    auth,
  });

  const pendingPatch: PendingTripPatchDto = {
    hasChanges: proposal.hasChanges,
    summary: proposal.summary,
    changeNotes: proposal.changeNotes,
    proposedDays: proposal.proposedDays,
    aiMeta: proposal.aiMeta,
    createdAt: new Date().toISOString(),
  };

  if (proposal.hasChanges) {
    await prisma.trip.updateMany({
      where: {
        id: tripId,
        ...ownerWhere,
      },
      data: {
        pendingAiPatch: pendingPatch as unknown as Prisma.InputJsonValue,
      },
    });
  }

  return pendingPatch;
}

/**
 * Atomically applies or dismisses `pendingAiPatch` upon explicit user approval.
 */
export async function applyAiPatchForOwnedTrip(
  auth: AuthContext,
  tripId: string,
  approve: boolean
): Promise<SavedTripDetailDto> {
  const prisma = getPrisma();
  const ownerWhere = scopeOwnedTripWhere(auth.userId);

  const row = await prisma.trip.findFirst({
    where: { id: tripId, ...ownerWhere },
    select: {
      id: true,
      startDate: true,
      nights: true,
      pendingAiPatch: true,
      destination: { select: { lat: true, lng: true } },
    },
  });

  if (!row) {
    throw new AppError(404, "TRIP_NOT_FOUND", "Saved trip plan could not be found.");
  }

  const pending = parsePendingPatch(row.pendingAiPatch);
  if (!pending) {
    throw new AppError(
      400,
      "NO_PENDING_SUGGESTION",
      "There is no pending AI suggestion to review on this trip."
    );
  }

  const startIso = row.startDate.toISOString().slice(0, 10);

  await prisma.$transaction(async (tx) => {
    if (!approve) {
      await tx.trip.update({
        where: { id: row.id },
        data: { pendingAiPatch: Prisma.DbNull },
      });
      return;
    }

    await tx.tripDay.deleteMany({ where: { tripId: row.id } });
    await tx.trip.update({
      where: { id: row.id },
      data: {
        pendingAiPatch: Prisma.DbNull,
        days: {
          create: pending.proposedDays
            .sort((a, b) => a.dayNumber - b.dayNumber)
            .slice(0, row.nights + 1)
            .map((day, idx) => ({
              dayNumber: idx + 1,
              tripDate: addUtcDaysDate(startIso, idx),
              stops: {
                create: day.stops.map((stop, sIdx) => ({
                  sortOrder: sIdx + 1,
                  timeSlot: stop.timeSlot,
                  title: stop.title,
                  notes: stop.notes ?? null,
                  lat: stop.isUnverified ? null : (stop.lat ?? row.destination.lat),
                  lng: stop.isUnverified ? null : (stop.lng ?? row.destination.lng),
                  isAiGenerated: Boolean(stop.isAiGenerated),
                })),
              },
            })),
        },
      },
    });
  });

  return getOwnedTripById(auth, tripId);
}

/**
 * Creates a fresh revocable privacy-safe share token (revoking older tokens cleanly).
 */
export async function createTripShareLink(
  auth: AuthContext,
  tripId: string
): Promise<{ shareToken: string; createdAt: string }> {
  const prisma = getPrisma();
  const ownerWhere = scopeOwnedTripWhere(auth.userId);

  const owned = await prisma.trip.findFirst({
    where: { id: tripId, ...ownerWhere },
    select: { id: true },
  });

  if (!owned) {
    throw new AppError(404, "TRIP_NOT_FOUND", "Saved trip plan could not be found.");
  }

  const existingActive = await prisma.tripShare.findFirst({
    where: { tripId: owned.id, revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: { shareToken: true, createdAt: true },
  });

  if (existingActive) {
    return {
      shareToken: existingActive.shareToken,
      createdAt: existingActive.createdAt.toISOString(),
    };
  }

  const shareToken = crypto.randomBytes(24).toString("base64url");
  const created = await prisma.tripShare.create({
    data: {
      tripId: owned.id,
      shareToken,
    },
    select: { shareToken: true, createdAt: true },
  });

  return {
    shareToken: created.shareToken,
    createdAt: created.createdAt.toISOString(),
  };
}

/**
 * Revokes all active share links for an owned trip immediately.
 */
export async function revokeTripShareLinks(
  auth: AuthContext,
  tripId: string
): Promise<{ revokedCount: number }> {
  const prisma = getPrisma();
  const ownerWhere = scopeOwnedTripWhere(auth.userId);

  const owned = await prisma.trip.findFirst({
    where: { id: tripId, ...ownerWhere },
    select: { id: true },
  });

  if (!owned) {
    throw new AppError(404, "TRIP_NOT_FOUND", "Saved trip plan could not be found.");
  }

  const result = await prisma.tripShare.updateMany({
    where: { tripId: owned.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  return { revokedCount: result.count };
}

function sanitizeSharedText(raw: string | null, originCity: string): string | null {
  if (!raw) return raw;
  const trimmedOrigin = originCity.trim();
  if (trimmedOrigin.length < 2) return raw;
  const escaped = trimmedOrigin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`\\b${escaped}\\b`, "gi");
  return raw.replace(pattern, "your departure city");
}

/**
 * Returns a strictly PII-free public snapshot for an active non-revoked share token.
 * Excludes user identity, emails, origin city, pending patches, and booking fields.
 */
export async function getSharedTripByToken(
  shareToken: string
): Promise<SharedTripSnapshotDto> {
  const prisma = getPrisma();
  const now = new Date();

  const share = await prisma.tripShare.findFirst({
    where: {
      shareToken,
      revokedAt: null,
      trip: {
        userId: { not: null },
        user: {
          isActive: true,
          OR: [{ isDemo: false }, { demoExpiresAt: { gt: now } }],
        },
      },
    },
    select: {
      trip: {
        select: {
          title: true,
          originCity: true,
          startDate: true,
          endDate: true,
          nights: true,
          travelersCount: true,
          estStayTravelPaise: true,
          recommendationReason: true,
          destination: {
            select: {
              slug: true,
              name: true,
              state: true,
              region: true,
              category: true,
              summary: true,
              lat: true,
              lng: true,
              imageUrl: true,
            },
          },
          days: {
            orderBy: { dayNumber: "asc" },
            select: {
              dayNumber: true,
              tripDate: true,
              stops: {
                orderBy: { sortOrder: "asc" },
                select: {
                  sortOrder: true,
                  timeSlot: true,
                  title: true,
                  notes: true,
                  lat: true,
                  lng: true,
                  isAiGenerated: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!share) {
    throw new AppError(
      404,
      "SHARED_TRIP_NOT_FOUND",
      "This shared trip link is invalid or has been revoked."
    );
  }

  const { trip } = share;
  return {
    title:
      sanitizeSharedText(trip.title, trip.originCity) ||
      defaultTripTitle(trip.destination.name, trip.nights),
    destination: trip.destination,
    startDate: trip.startDate.toISOString().slice(0, 10),
    endDate: trip.endDate.toISOString().slice(0, 10),
    nights: trip.nights,
    travelersCount: trip.travelersCount,
    estStayTravelPaise: trip.estStayTravelPaise,
    recommendationReason: sanitizeSharedText(trip.recommendationReason, trip.originCity),
    days: trip.days.map((d) => ({
      dayNumber: d.dayNumber,
      tripDate: d.tripDate.toISOString().slice(0, 10),
      stops: d.stops.map((s) => ({
        ...s,
        title: sanitizeSharedText(s.title, trip.originCity) ?? s.title,
        notes: sanitizeSharedText(s.notes, trip.originCity),
      })),
    })),
    privacyNotice:
      "Read-only trip preview. Personal account details, origin cities, and sandbox bookings are excluded.",
  };
}
