import crypto from "node:crypto";
import { Prisma } from "../../generated/prisma/client.js";
import type { AuthContext } from "../../middlewares/auth.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { sha256Hex } from "../../shared/hmac.js";
import {
  assertNonShowcaseActorId,
  scopeOwnedBookingWhere,
  scopeOwnedTripWhere,
} from "../../shared/ownership.js";
import { getPrisma } from "../../shared/prisma.js";
import { computeDateDiffNights } from "../planner/planner.schema.js";
import {
  BOOKING_HOLD_MINUTES,
  SIMULATED_STAY_TAX_RATE,
  SIMULATED_TRANSPORT_TAX_RATE,
  type CreateBookingInput,
} from "./bookings.schema.js";

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface BookingItemDto {
  id: string;
  itemType: "HOTEL" | "TRANSPORT";
  sandboxHotelId: string | null;
  sandboxTransportId: string | null;
  titleSnapshot: string;
  quantity: number;
  unitPricePaise: number;
  lineTotalPaise: number;
}

export interface BookingDto {
  id: string;
  userId: string;
  tripId: string | null;
  bookingRef: string;
  status: "DRAFT" | "HELD" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
  isSandbox: true;
  currency: "INR";
  staySubtotalPaise: number;
  transportSubtotalPaise: number;
  simulatedTaxPaise: number;
  totalPaise: number;
  leadTravelerName: string;
  holdExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: BookingItemDto[];
}

export interface CreateBookingResult {
  booking: BookingDto;
  replayed: boolean;
  expiresInSeconds: number | null;
}

interface BookingRecordShape {
  id: string;
  userId: string;
  tripId: string | null;
  idempotencyKey: string;
  bookingRef: string;
  status: "DRAFT" | "HELD" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
  staySubtotalPaise: number;
  transportSubtotalPaise: number;
  simulatedTaxPaise: number;
  totalPaise: number;
  leadTravelerName: string;
  holdExpiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  items: Array<{
    id: string;
    itemType: "HOTEL" | "TRANSPORT";
    sandboxHotelId: string | null;
    sandboxTransportId: string | null;
    titleSnapshot: string;
    quantity: number;
    unitPricePaise: number;
    lineTotalPaise: number;
  }>;
}

interface HotelRecordShape {
  id: string;
  name: string;
  code: string;
  pricePerNightPaise: number;
  isActive: boolean;
  isSandbox: boolean;
  destination: { id: string; name: string };
}

interface TransportRecordShape {
  id: string;
  code: string;
  carrierName: string;
  mode: "FLIGHT" | "TRAIN" | "BUS";
  originCity: string;
  arrivalCity: string | null;
  pricePerPersonPaise: number;
  isActive: boolean;
  isSandbox: boolean;
  destination: { id: string; name: string };
}

export interface BookingsTxClient {
  trip: {
    findFirst: (args: {
      where: Record<string, unknown>;
      select: Record<string, boolean>;
    }) => Promise<{ id: string; nights: number; destinationId: string } | null>;
  };
  sandboxHotel: {
    findFirst: (args: {
      where: Record<string, unknown>;
      select: Record<string, unknown>;
    }) => Promise<HotelRecordShape | null>;
  };
  sandboxTransport: {
    findFirst: (args: {
      where: Record<string, unknown>;
      select: Record<string, unknown>;
    }) => Promise<TransportRecordShape | null>;
  };
  booking: {
    findFirst: (args: {
      where: Record<string, unknown>;
      include?: Record<string, unknown>;
    }) => Promise<BookingRecordShape | null>;
    findMany: (args: {
      where: Record<string, unknown>;
      orderBy?: Record<string, unknown>[];
      include?: Record<string, unknown>;
    }) => Promise<BookingRecordShape[]>;
    create: (args: {
      data: Record<string, unknown>;
      include?: Record<string, unknown>;
    }) => Promise<BookingRecordShape>;
    updateMany: (args: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }) => Promise<{ count: number }>;
  };
  auditLog: {
    create: (args: { data: Record<string, unknown> }) => Promise<unknown>;
  };
}

export interface BookingsDataClient extends BookingsTxClient {
  $transaction: <T>(fn: (tx: BookingsTxClient) => Promise<T>) => Promise<T>;
}

export interface BookingsServiceDeps {
  prisma?: BookingsDataClient;
  now?: () => Date;
}

const BOOKING_INCLUDE = {
  items: {
    orderBy: [{ itemType: "asc" as const }, { titleSnapshot: "asc" as const }],
  },
};

function getDataClient(deps?: BookingsServiceDeps): BookingsDataClient {
  return (deps?.prisma ?? getPrisma()) as unknown as BookingsDataClient;
}

function getNow(deps?: BookingsServiceDeps): Date {
  return deps?.now ? deps.now() : new Date();
}

function generateBookingRef(): string {
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += REF_ALPHABET[crypto.randomInt(0, REF_ALPHABET.length)]!;
  }
  return `RF-${suffix}`;
}

function buildScopedIdempotencyKey(userId: string, rawKey: string): string {
  return `${userId}:${sha256Hex(rawKey)}`;
}

function toBookingDto(record: BookingRecordShape): BookingDto {
  return {
    id: record.id,
    userId: record.userId,
    tripId: record.tripId,
    bookingRef: record.bookingRef,
    status: record.status,
    isSandbox: true,
    currency: "INR",
    staySubtotalPaise: record.staySubtotalPaise,
    transportSubtotalPaise: record.transportSubtotalPaise,
    simulatedTaxPaise: record.simulatedTaxPaise,
    totalPaise: record.totalPaise,
    leadTravelerName: record.leadTravelerName,
    holdExpiresAt: record.holdExpiresAt ? record.holdExpiresAt.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    items: record.items.map((item) => ({
      id: item.id,
      itemType: item.itemType,
      sandboxHotelId: item.sandboxHotelId,
      sandboxTransportId: item.sandboxTransportId,
      titleSnapshot: item.titleSnapshot,
      quantity: item.quantity,
      unitPricePaise: item.unitPricePaise,
      lineTotalPaise: item.lineTotalPaise,
    })),
  };
}

function computeHoldRemainingSeconds(record: BookingRecordShape, now: Date): number | null {
  if (record.status !== "HELD" || !record.holdExpiresAt) {
    return null;
  }
  return Math.max(0, Math.floor((record.holdExpiresAt.getTime() - now.getTime()) / 1000));
}

async function expireStaleHeldBookings(
  client: BookingsTxClient,
  safeUserId: string,
  records: BookingRecordShape[],
  now: Date
): Promise<BookingRecordShape[]> {
  const expiredIds = records
    .filter(
      (b) =>
        b.status === "HELD" &&
        b.holdExpiresAt !== null &&
        b.holdExpiresAt.getTime() <= now.getTime()
    )
    .map((b) => b.id);

  if (expiredIds.length === 0) {
    return records;
  }

  await client.booking.updateMany({
    where: {
      id: { in: expiredIds },
      userId: safeUserId,
      status: "HELD",
      holdExpiresAt: { lte: now },
    },
    data: {
      status: "EXPIRED",
      updatedAt: now,
    },
  });

  const expiredSet = new Set(expiredIds);
  return records.map((b) =>
    expiredSet.has(b.id)
      ? {
          ...b,
          status: "EXPIRED",
          updatedAt: now,
        }
      : b
  );
}

/**
 * Computes simulated Indian stay + transit tax strictly in integer paise.
 */
export function calculateSimulatedTaxPaise(
  staySubtotalPaise: number,
  transportSubtotalPaise: number
): number {
  const stayTax = Math.round(staySubtotalPaise * SIMULATED_STAY_TAX_RATE);
  const transitTax = Math.round(transportSubtotalPaise * SIMULATED_TRANSPORT_TAX_RATE);
  return stayTax + transitTax;
}

/**
 * Atomically creates a HELD sandbox booking (15-minute expiry) with idempotency deduplication
 * and strictly server-recalculated integer-paise line items & totals.
 */
export async function createHeldBooking(
  auth: AuthContext,
  input: CreateBookingInput,
  rawIdempotencyKey: string,
  deps?: BookingsServiceDeps
): Promise<CreateBookingResult> {
  const safeUserId = assertNonShowcaseActorId(auth.userId);
  const client = getDataClient(deps);
  const now = getNow(deps);
  const scopedKey = buildScopedIdempotencyKey(safeUserId, rawIdempotencyKey);

  const existing = await client.booking.findFirst({
    where: {
      idempotencyKey: scopedKey,
      ...scopeOwnedBookingWhere(safeUserId),
    },
    include: BOOKING_INCLUDE,
  });

  if (existing) {
    const [freshExisting] = await expireStaleHeldBookings(client, safeUserId, [existing], now);
    const resolved = freshExisting!;
    return {
      booking: toBookingDto(resolved),
      replayed: true,
      expiresInSeconds: computeHoldRemainingSeconds(resolved, now),
    };
  }

  try {
    const created = await client.$transaction(async (tx) => {
      let tripNights: number | null = null;
      if (input.tripId) {
        const ownedTrip = await tx.trip.findFirst({
          where: {
            id: input.tripId,
            ...scopeOwnedTripWhere(safeUserId),
          },
          select: { id: true, nights: true, destinationId: true },
        });
        if (!ownedTrip) {
          throw new AppError(
            404,
            "TRIP_NOT_FOUND",
            "Linked trip could not be found or you do not have access to it."
          );
        }
        tripNights = ownedTrip.nights;
      }

      const effectiveNights =
        input.startDate && input.endDate
          ? computeDateDiffNights(input.startDate, input.endDate)
          : (input.nights ?? tripNights ?? 3);

      const effectiveRooms =
        input.rooms ?? Math.max(1, Math.ceil(input.travelersCount / 2));

      const itemsToCreate: Array<{
        itemType: "HOTEL" | "TRANSPORT";
        sandboxHotelId: string | null;
        sandboxTransportId: string | null;
        titleSnapshot: string;
        quantity: number;
        unitPricePaise: number;
        lineTotalPaise: number;
      }> = [];

      let staySubtotalPaise = 0;
      let transportSubtotalPaise = 0;

      if (input.hotelId) {
        const hotel = await tx.sandboxHotel.findFirst({
          where: { id: input.hotelId, isActive: true },
          select: {
            id: true,
            name: true,
            code: true,
            pricePerNightPaise: true,
            isActive: true,
            isSandbox: true,
            destination: { select: { id: true, name: true } },
          },
        });
        if (!hotel) {
          throw new AppError(
            404,
            "HOTEL_NOT_FOUND",
            "Selected sandbox stay could not be found or is inactive."
          );
        }

        const roomNights = effectiveNights * effectiveRooms;
        const unitPricePaise = hotel.pricePerNightPaise;
        const lineTotalPaise = roomNights * unitPricePaise;
        staySubtotalPaise = lineTotalPaise;

        itemsToCreate.push({
          itemType: "HOTEL",
          sandboxHotelId: hotel.id,
          sandboxTransportId: null,
          titleSnapshot: `${hotel.name} (${effectiveNights} ${effectiveNights === 1 ? "night" : "nights"}, ${effectiveRooms} ${effectiveRooms === 1 ? "room" : "rooms"})`,
          quantity: roomNights,
          unitPricePaise,
          lineTotalPaise,
        });
      }

      if (input.transportId) {
        const transport = await tx.sandboxTransport.findFirst({
          where: { id: input.transportId, isActive: true },
          select: {
            id: true,
            code: true,
            carrierName: true,
            mode: true,
            originCity: true,
            arrivalCity: true,
            pricePerPersonPaise: true,
            isActive: true,
            isSandbox: true,
            destination: { select: { id: true, name: true } },
          },
        });
        if (!transport) {
          throw new AppError(
            404,
            "TRANSPORT_NOT_FOUND",
            "Selected sandbox transport route could not be found or is inactive."
          );
        }

        const legMultiplier = input.roundTrip ? 2 : 1;
        const unitPricePaise = transport.pricePerPersonPaise * legMultiplier;
        const quantity = input.travelersCount;
        const lineTotalPaise = quantity * unitPricePaise;
        transportSubtotalPaise = lineTotalPaise;

        const destLabel = transport.arrivalCity ?? transport.destination.name;
        const tripTypeLabel = input.roundTrip ? "Round-trip" : "One-way";
        itemsToCreate.push({
          itemType: "TRANSPORT",
          sandboxHotelId: null,
          sandboxTransportId: transport.id,
          titleSnapshot: `${transport.carrierName} ${transport.code} (${transport.originCity} -> ${destLabel}, ${tripTypeLabel})`,
          quantity,
          unitPricePaise,
          lineTotalPaise,
        });
      }

      const simulatedTaxPaise = calculateSimulatedTaxPaise(
        staySubtotalPaise,
        transportSubtotalPaise
      );
      const totalPaise = staySubtotalPaise + transportSubtotalPaise + simulatedTaxPaise;
      const holdExpiresAt = new Date(now.getTime() + BOOKING_HOLD_MINUTES * 60 * 1000);

      let bookingRef = generateBookingRef();
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const clash = await tx.booking.findFirst({
          where: { bookingRef },
        });
        if (!clash) break;
        bookingRef = generateBookingRef();
      }

      const booking = await tx.booking.create({
        data: {
          userId: safeUserId,
          tripId: input.tripId ?? null,
          idempotencyKey: scopedKey,
          bookingRef,
          status: "HELD",
          staySubtotalPaise,
          transportSubtotalPaise,
          simulatedTaxPaise,
          totalPaise,
          leadTravelerName: input.leadTravelerName,
          holdExpiresAt,
          items: {
            create: itemsToCreate,
          },
        },
        include: BOOKING_INCLUDE,
      });

      await tx.auditLog.create({
        data: {
          actorUserId: safeUserId,
          actorIsDemo: auth.isDemo,
          action: "BOOKING_HELD",
          resourceType: "BOOKING",
          resourceId: booking.id,
          metadata: {
            bookingRef: booking.bookingRef,
            totalPaise: booking.totalPaise,
            hasHotel: Boolean(input.hotelId),
            hasTransport: Boolean(input.transportId),
            holdExpiresAt: holdExpiresAt.toISOString(),
          },
        },
      });

      return booking;
    });

    return {
      booking: toBookingDto(created),
      replayed: false,
      expiresInSeconds: computeHoldRemainingSeconds(created, now),
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const target = String(error.meta?.target ?? "");
      if (target.includes("idempotency_key")) {
        const replayedRecord = await client.booking.findFirst({
          where: {
            idempotencyKey: scopedKey,
            ...scopeOwnedBookingWhere(safeUserId),
          },
          include: BOOKING_INCLUDE,
        });
        if (replayedRecord) {
          const [freshRecord] = await expireStaleHeldBookings(
            client,
            safeUserId,
            [replayedRecord],
            now
          );
          const resolved = freshRecord!;
          return {
            booking: toBookingDto(resolved),
            replayed: true,
            expiresInSeconds: computeHoldRemainingSeconds(resolved, now),
          };
        }
      }
    }
    throw error;
  }
}

/**
 * Lists bookings owned by the authenticated actor after lazily expiring any stale HELD holds.
 */
export async function listOwnedBookings(
  auth: AuthContext,
  deps?: BookingsServiceDeps
): Promise<{ bookings: BookingDto[] }> {
  const safeUserId = assertNonShowcaseActorId(auth.userId);
  const client = getDataClient(deps);
  const now = getNow(deps);

  const records = await client.booking.findMany({
    where: scopeOwnedBookingWhere(safeUserId),
    orderBy: [{ createdAt: "desc" }],
    include: BOOKING_INCLUDE,
  });

  const updatedRecords = await expireStaleHeldBookings(client, safeUserId, records, now);
  return {
    bookings: updatedRecords.map(toBookingDto),
  };
}

/**
 * Retrieves a single owned booking, lazily transitioning HELD -> EXPIRED when past expiry.
 */
export async function getOwnedBookingById(
  auth: AuthContext,
  bookingId: string,
  deps?: BookingsServiceDeps
): Promise<BookingDto> {
  const safeUserId = assertNonShowcaseActorId(auth.userId);
  const client = getDataClient(deps);
  const now = getNow(deps);

  const record = await client.booking.findFirst({
    where: {
      id: bookingId,
      ...scopeOwnedBookingWhere(safeUserId),
    },
    include: BOOKING_INCLUDE,
  });

  if (!record) {
    throw new AppError(
      404,
      "BOOKING_NOT_FOUND",
      "Booking could not be found or you do not have access to it."
    );
  }

  const [freshRecord] = await expireStaleHeldBookings(client, safeUserId, [record], now);
  return toBookingDto(freshRecord!);
}
