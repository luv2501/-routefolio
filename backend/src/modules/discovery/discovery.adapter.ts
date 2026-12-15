import type { Prisma } from "../../generated/prisma/client.js";
import { resolveValidatedHubCoords } from "../../shared/hubCoords.js";
import {
  getOsmHotelReferencesForSlug,
  resolveAirportByIata,
  type OsmHotelReference,
} from "../../shared/referenceData.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { getPrisma } from "../../shared/prisma.js";
import {
  STAY_TRAVEL_EXCLUSIONS,
  type PlannerHotelCandidate,
  type PlannerTransportCandidate,
} from "../planner/planner.estimator.js";
import type { StayTierCode } from "../planner/planner.schema.js";
import {
  resolveStayNights,
  type DiscoveryHotelsQuery,
  type DiscoveryQuoteRequest,
  type DiscoveryTransportMode,
  type DiscoveryTransportsQuery,
  type HotelSortOption,
  type TransportSortOption,
} from "./discovery.schema.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

export interface DiscoveryHotelRow extends PlannerHotelCandidate {
  destination: DiscoveryDestinationSummary;
}

export interface DiscoveryTransportRow extends PlannerTransportCandidate {
  destination: DiscoveryDestinationSummary;
}

export interface DiscoveryHotelItemDto extends DiscoveryHotelRow {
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

export interface DiscoveryTransportItemDto extends DiscoveryTransportRow {
  originCoords: { lat: number; lng: number } | null;
  arrivalCoords: { lat: number; lng: number } | null;
  originAirportName?: string | null;
  arrivalAirportName?: string | null;
  quote: {
    travelers: number;
    roundTrip: boolean;
    perPersonPaise: number;
    transportSubtotalPaise: number;
    currency: "INR";
    isSandbox: true;
  };
}

export interface DiscoveryHotelListResponseDto {
  items: DiscoveryHotelItemDto[];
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

export interface DiscoveryHotelDetailDto extends DiscoveryHotelItemDto {
  alternatives: DiscoveryHotelItemDto[];
  exclusions: string[];
}

export interface DiscoveryTransportListResponseDto {
  items: DiscoveryTransportItemDto[];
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

export interface DiscoveryTransportDetailDto extends DiscoveryTransportItemDto {
  alternatives: DiscoveryTransportItemDto[];
  exclusions: string[];
}

export interface DiscoveryQuoteResponseDto {
  currency: "INR";
  isSandbox: true;
  nights: number;
  rooms: number;
  travelers: number;
  roundTrip: boolean;
  hotel: DiscoveryHotelItemDto | null;
  transport: DiscoveryTransportItemDto | null;
  staySubtotalPaise: number;
  transportSubtotalPaise: number;
  estStayTravelPaise: number;
  perPersonPaise: number;
  exclusions: string[];
}

export interface DiscoveryDataClient {
  sandboxHotel: {
    count(args: Prisma.SandboxHotelCountArgs): Promise<number>;
    findMany(args: Prisma.SandboxHotelFindManyArgs): Promise<unknown[]>;
    findFirst(args: Prisma.SandboxHotelFindFirstArgs): Promise<unknown | null>;
  };
  sandboxTransport: {
    count(args: Prisma.SandboxTransportCountArgs): Promise<number>;
    findMany(args: Prisma.SandboxTransportFindManyArgs): Promise<unknown[]>;
    findFirst(args: Prisma.SandboxTransportFindFirstArgs): Promise<unknown | null>;
  };
}

export interface DiscoveryProviderAdapter {
  readonly providerName: string;
  searchHotels(query: DiscoveryHotelsQuery): Promise<DiscoveryHotelListResponseDto>;
  getHotelDetail(
    idOrCode: string,
    opts: { nights: number; travelers: number }
  ): Promise<DiscoveryHotelDetailDto>;
  searchTransports(
    query: DiscoveryTransportsQuery
  ): Promise<DiscoveryTransportListResponseDto>;
  getTransportDetail(
    idOrCode: string,
    opts: { travelers: number; roundTrip: boolean }
  ): Promise<DiscoveryTransportDetailDto>;
  computeSelectionQuote(input: DiscoveryQuoteRequest): Promise<DiscoveryQuoteResponseDto>;
}

const DESTINATION_SELECT = {
  id: true,
  slug: true,
  name: true,
  state: true,
  region: true,
  category: true,
  nearestHubCity: true,
  lat: true,
  lng: true,
  imageUrl: true,
} satisfies Prisma.DestinationSelect;

const HOTEL_SELECT = {
  id: true,
  code: true,
  name: true,
  tier: true,
  locality: true,
  pricePerNightPaise: true,
  amenities: true,
  isSandbox: true,
  destination: { select: DESTINATION_SELECT },
} satisfies Prisma.SandboxHotelSelect;

const TRANSPORT_SELECT = {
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
  destination: { select: DESTINATION_SELECT },
} satisfies Prisma.SandboxTransportSelect;

const TIER_ORDER: Record<StayTierCode, number> = {
  BUDGET: 1,
  BALANCED: 2,
  COMFORT: 3,
};

function enrichHotelQuote(
  row: DiscoveryHotelRow,
  nights: number,
  travelers: number
): DiscoveryHotelItemDto {
  const rooms = Math.max(1, Math.ceil(travelers / 2));
  const staySubtotalPaise = row.pricePerNightPaise * nights * rooms;
  return {
    ...row,
    isSandbox: true,
    quote: {
      nights,
      rooms,
      travelers,
      staySubtotalPaise,
      perPersonPaise: Math.round(staySubtotalPaise / travelers),
      currency: "INR",
      isSandbox: true,
    },
  };
}

function enrichTransportQuote(
  row: DiscoveryTransportRow,
  travelers: number,
  roundTrip: boolean
): DiscoveryTransportItemDto {
  const perPersonPaise = row.pricePerPersonPaise * (roundTrip ? 2 : 1);
  const transportSubtotalPaise = perPersonPaise * travelers;
  const originAirport =
    row.mode === "FLIGHT" ? resolveAirportByIata(row.originCode) : null;
  const arrivalAirport =
    row.mode === "FLIGHT" ? resolveAirportByIata(row.arrivalCode) : null;

  const originCoords =
    resolveValidatedHubCoords(row.originCity) ??
    (originAirport ? { lat: originAirport.lat, lng: originAirport.lng } : null);
  const arrivalCityName = row.arrivalCity ?? row.destination.name;
  const arrivalCoords =
    (arrivalAirport ? { lat: arrivalAirport.lat, lng: arrivalAirport.lng } : null) ??
    resolveValidatedHubCoords(arrivalCityName) ??
    (arrivalCityName.toLowerCase() === row.destination.name.toLowerCase()
      ? { lat: row.destination.lat, lng: row.destination.lng }
      : null);

  return {
    ...row,
    originCoords,
    arrivalCoords,
    originAirportName: originAirport?.name ?? null,
    arrivalAirportName: arrivalAirport?.name ?? null,
    isSandbox: true,
    quote: {
      travelers,
      roundTrip,
      perPersonPaise,
      transportSubtotalPaise,
      currency: "INR",
      isSandbox: true,
    },
  };
}

function parseAmenitiesFilter(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Provider Adapter querying the seeded PostgreSQL sandbox hotels & transports.
 * Isolates inventory sourcing behind `DiscoveryProviderAdapter` so future feeds
 * remain drop-in without leaking live billing or fabricated prices.
 */
export class SandboxDiscoveryProviderAdapter implements DiscoveryProviderAdapter {
  readonly providerName = "sandbox-postgres-adapter";
  private readonly clientProvider: () => DiscoveryDataClient;

  constructor(prismaClient?: DiscoveryDataClient) {
    this.clientProvider = () =>
      prismaClient ?? (getPrisma() as unknown as DiscoveryDataClient);
  }

  async searchHotels(
    query: DiscoveryHotelsQuery
  ): Promise<DiscoveryHotelListResponseDto> {
    const prisma = this.clientProvider();
    const nights = resolveStayNights(query);
    const amenitiesFilter = parseAmenitiesFilter(query.amenities);

    const andConditions: Prisma.SandboxHotelWhereInput[] = [
      { isActive: true, destination: { isActive: true } },
    ];

    if (query.q) {
      andConditions.push({
        OR: [
          { name: { contains: query.q, mode: "insensitive" } },
          { locality: { contains: query.q, mode: "insensitive" } },
          { destination: { name: { contains: query.q, mode: "insensitive" } } },
          { destination: { state: { contains: query.q, mode: "insensitive" } } },
        ],
      });
    }

    if (query.destination) {
      andConditions.push({ destination: { slug: query.destination } });
    }

    if (query.tier) {
      andConditions.push({ tier: query.tier });
    }

    if (query.maxNightlyPaise !== undefined) {
      andConditions.push({ pricePerNightPaise: { lte: query.maxNightlyPaise } });
    }

    for (const amenity of amenitiesFilter) {
      andConditions.push({ amenities: { has: amenity } });
    }

    const where: Prisma.SandboxHotelWhereInput =
      andConditions.length === 1 ? andConditions[0]! : { AND: andConditions };

    const orderBy: Prisma.SandboxHotelOrderByWithRelationInput[] =
      query.sort === "price_desc"
        ? [{ pricePerNightPaise: "desc" }, { name: "asc" }]
        : query.sort === "name_asc"
          ? [{ name: "asc" }]
          : [{ pricePerNightPaise: "asc" }, { name: "asc" }];

    const [rows, catalogRows] = await Promise.all([
      prisma.sandboxHotel.findMany({
        where,
        orderBy,
        select: HOTEL_SELECT,
      }) as Promise<DiscoveryHotelRow[]>,
      prisma.sandboxHotel.findMany({
        where: { isActive: true, destination: { isActive: true } },
        select: { amenities: true },
      }) as Promise<Array<{ amenities: string[] }>>,
    ]);

    const sortedRows =
      query.sort === "tier"
        ? [...rows].sort(
            (a, b) =>
              TIER_ORDER[a.tier] - TIER_ORDER[b.tier] ||
              a.pricePerNightPaise - b.pricePerNightPaise
          )
        : rows;

    const totalCount = sortedRows.length;
    const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / query.pageSize);
    const skip = (query.page - 1) * query.pageSize;
    const paged = sortedRows
      .slice(skip, skip + query.pageSize)
      .map((row) => enrichHotelQuote(row, nights, query.travelers));

    const availableAmenities = Array.from(
      new Set(catalogRows.flatMap((r) => r.amenities))
    ).sort((a, b) => a.localeCompare(b));

    const refSlug =
      query.destination ?? (query.q ? paged[0]?.destination.slug : undefined);
    const realHotelReferences = refSlug ? getOsmHotelReferencesForSlug(refSlug) : [];

    return {
      items: paged,
      totalCount,
      catalogCount: catalogRows.length,
      availableAmenities,
      ...(realHotelReferences.length > 0
        ? {
            realHotelReferences,
            realHotelReferenceNote:
              "Real-world property locations listed from OpenStreetMap (ODbL) for geographic reference only — separate from simulated Routefolio stay packages.",
          }
        : {}),
      page: query.page,
      pageSize: query.pageSize,
      totalPages,
      appliedFilters: {
        q: query.q ?? null,
        destination: query.destination ?? null,
        tier: query.tier ?? null,
        nights,
        travelers: query.travelers,
        maxNightlyPaise: query.maxNightlyPaise ?? null,
        amenities: amenitiesFilter,
        sort: query.sort,
      },
    };
  }

  async getHotelDetail(
    idOrCode: string,
    opts: { nights: number; travelers: number }
  ): Promise<DiscoveryHotelDetailDto> {
    const prisma = this.clientProvider();
    const byId = UUID_RE.test(idOrCode);

    const row = (await prisma.sandboxHotel.findFirst({
      where: byId
        ? { id: idOrCode, isActive: true }
        : { code: idOrCode, isActive: true },
      select: HOTEL_SELECT,
    })) as DiscoveryHotelRow | null;

    if (!row) {
      throw new AppError(404, "HOTEL_NOT_FOUND", "Sandbox stay could not be found.");
    }

    const siblings = (await prisma.sandboxHotel.findMany({
      where: {
        destinationId: row.destination.id,
        id: { not: row.id },
        isActive: true,
      },
      orderBy: { pricePerNightPaise: "asc" },
      select: HOTEL_SELECT,
    })) as DiscoveryHotelRow[];

    return {
      ...enrichHotelQuote(row, opts.nights, opts.travelers),
      alternatives: siblings.map((s) => enrichHotelQuote(s, opts.nights, opts.travelers)),
      exclusions: [...STAY_TRAVEL_EXCLUSIONS],
    };
  }

  async searchTransports(
    query: DiscoveryTransportsQuery
  ): Promise<DiscoveryTransportListResponseDto> {
    const prisma = this.clientProvider();
    const roundTrip = Boolean(query.roundTrip || query.returnDate);

    const baseConditions: Prisma.SandboxTransportWhereInput[] = [
      { isActive: true, destination: { isActive: true } },
    ];

    if (query.q) {
      baseConditions.push({
        OR: [
          { carrierName: { contains: query.q, mode: "insensitive" } },
          { originCity: { contains: query.q, mode: "insensitive" } },
          { originCode: { contains: query.q, mode: "insensitive" } },
          { arrivalCity: { contains: query.q, mode: "insensitive" } },
          { arrivalCode: { contains: query.q, mode: "insensitive" } },
          { code: { contains: query.q, mode: "insensitive" } },
          { destination: { name: { contains: query.q, mode: "insensitive" } } },
          { destination: { state: { contains: query.q, mode: "insensitive" } } },
        ],
      });
    }

    if (query.destination) {
      baseConditions.push({ destination: { slug: query.destination } });
    }

    if (query.origin) {
      baseConditions.push({ originCity: { contains: query.origin, mode: "insensitive" } });
    }

    if (query.maxPricePaise !== undefined) {
      baseConditions.push({ pricePerPersonPaise: { lte: query.maxPricePaise } });
    }

    const baseWhere: Prisma.SandboxTransportWhereInput =
      baseConditions.length === 1 ? baseConditions[0]! : { AND: baseConditions };

    const where: Prisma.SandboxTransportWhereInput = query.mode
      ? { AND: [...baseConditions, { mode: query.mode }] }
      : baseWhere;

    const orderBy: Prisma.SandboxTransportOrderByWithRelationInput[] =
      query.sort === "price_desc"
        ? [{ pricePerPersonPaise: "desc" }, { durationMins: "asc" }]
        : query.sort === "duration_asc"
          ? [{ durationMins: "asc" }, { pricePerPersonPaise: "asc" }]
          : query.sort === "departure_asc"
            ? [{ departureTime: "asc" }, { pricePerPersonPaise: "asc" }]
            : [{ pricePerPersonPaise: "asc" }, { durationMins: "asc" }];

    const [matchingRows, unfilteredForCounts, catalogRows] = await Promise.all([
      prisma.sandboxTransport.findMany({
        where,
        orderBy,
        select: TRANSPORT_SELECT,
      }) as Promise<DiscoveryTransportRow[]>,
      prisma.sandboxTransport.findMany({
        where: baseWhere,
        select: { mode: true },
      }) as Promise<Array<{ mode: DiscoveryTransportMode }>>,
      prisma.sandboxTransport.findMany({
        where: { isActive: true, destination: { isActive: true } },
        select: { originCity: true },
      }) as Promise<Array<{ originCity: string }>>,
    ]);

    const modeCounts: Record<DiscoveryTransportMode, number> = {
      FLIGHT: 0,
      TRAIN: 0,
      BUS: 0,
    };
    for (const r of unfilteredForCounts) {
      modeCounts[r.mode] += 1;
    }

    const totalCount = matchingRows.length;
    const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / query.pageSize);
    const skip = (query.page - 1) * query.pageSize;
    const paged = matchingRows
      .slice(skip, skip + query.pageSize)
      .map((row) => enrichTransportQuote(row, query.travelers, roundTrip));

    const availableOrigins = Array.from(
      new Set(catalogRows.map((r) => r.originCity))
    ).sort((a, b) => a.localeCompare(b));

    return {
      items: paged,
      totalCount,
      catalogCount: catalogRows.length,
      availableOrigins,
      modeCounts,
      page: query.page,
      pageSize: query.pageSize,
      totalPages,
      appliedFilters: {
        q: query.q ?? null,
        destination: query.destination ?? null,
        origin: query.origin ?? null,
        mode: query.mode ?? null,
        roundTrip,
        travelers: query.travelers,
        maxPricePaise: query.maxPricePaise ?? null,
        sort: query.sort,
      },
    };
  }

  async getTransportDetail(
    idOrCode: string,
    opts: { travelers: number; roundTrip: boolean }
  ): Promise<DiscoveryTransportDetailDto> {
    const prisma = this.clientProvider();
    const byId = UUID_RE.test(idOrCode);

    const row = (await prisma.sandboxTransport.findFirst({
      where: byId
        ? { id: idOrCode, isActive: true }
        : { code: idOrCode, isActive: true },
      select: TRANSPORT_SELECT,
    })) as DiscoveryTransportRow | null;

    if (!row) {
      throw new AppError(
        404,
        "TRANSPORT_NOT_FOUND",
        "Sandbox transport route could not be found."
      );
    }

    const siblings = (await prisma.sandboxTransport.findMany({
      where: {
        destinationId: row.destination.id,
        id: { not: row.id },
        isActive: true,
      },
      orderBy: [{ pricePerPersonPaise: "asc" }],
      take: 5,
      select: TRANSPORT_SELECT,
    })) as DiscoveryTransportRow[];

    return {
      ...enrichTransportQuote(row, opts.travelers, opts.roundTrip),
      alternatives: siblings.map((s) =>
        enrichTransportQuote(s, opts.travelers, opts.roundTrip)
      ),
      exclusions: [...STAY_TRAVEL_EXCLUSIONS],
    };
  }

  async computeSelectionQuote(
    input: DiscoveryQuoteRequest
  ): Promise<DiscoveryQuoteResponseDto> {
    const prisma = this.clientProvider();
    const rooms = Math.max(1, Math.ceil(input.travelers / 2));

    let hotelItem: DiscoveryHotelItemDto | null = null;
    if (input.hotelId) {
      const hotel = (await prisma.sandboxHotel.findFirst({
        where: { id: input.hotelId, isActive: true },
        select: HOTEL_SELECT,
      })) as DiscoveryHotelRow | null;
      if (!hotel) {
        throw new AppError(404, "HOTEL_NOT_FOUND", "Selected stay could not be found.");
      }
      hotelItem = enrichHotelQuote(hotel, input.nights, input.travelers);
    }

    let transportItem: DiscoveryTransportItemDto | null = null;
    if (input.transportId) {
      const tr = (await prisma.sandboxTransport.findFirst({
        where: { id: input.transportId, isActive: true },
        select: TRANSPORT_SELECT,
      })) as DiscoveryTransportRow | null;
      if (!tr) {
        throw new AppError(
          404,
          "TRANSPORT_NOT_FOUND",
          "Selected transport route could not be found."
        );
      }
      transportItem = enrichTransportQuote(tr, input.travelers, input.roundTrip);
    }

    const staySubtotalPaise = hotelItem?.quote.staySubtotalPaise ?? 0;
    const transportSubtotalPaise = transportItem?.quote.transportSubtotalPaise ?? 0;
    const estStayTravelPaise = staySubtotalPaise + transportSubtotalPaise;

    return {
      currency: "INR",
      isSandbox: true,
      nights: input.nights,
      rooms,
      travelers: input.travelers,
      roundTrip: input.roundTrip,
      hotel: hotelItem,
      transport: transportItem,
      staySubtotalPaise,
      transportSubtotalPaise,
      estStayTravelPaise,
      perPersonPaise: Math.round(estStayTravelPaise / input.travelers),
      exclusions: [...STAY_TRAVEL_EXCLUSIONS],
    };
  }
}

export const defaultDiscoveryAdapter = new SandboxDiscoveryProviderAdapter();
