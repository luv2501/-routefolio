import type { Prisma } from "../../generated/prisma/client.js";
import {
  getOsmHotelReferencesForSlug,
  resolveAirportByIata,
  type OsmHotelReference,
} from "../../shared/referenceData.js";
import { resolveValidatedHubCoords } from "../../shared/hubCoords.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { getPrisma } from "../../shared/prisma.js";
import type {
  BestMonthCode,
  DestinationCategoryCode,
  DestinationSortOption,
  IndiaRegionCode,
  ListDestinationsQuery,
} from "./destinations.schema.js";

export interface DestinationListItemDto {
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

export interface DestinationCuratedSpotDto {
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

export interface DestinationSampleStayDto {
  id: string;
  code: string;
  name: string;
  tier: "BUDGET" | "BALANCED" | "COMFORT";
  locality: string;
  pricePerNightPaise: number;
  amenities: string[];
  isSandbox: boolean;
}

export interface DestinationSampleTransportDto {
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

export interface DestinationDetailDto extends DestinationListItemDto {
  description: string;
  curatedSpots: DestinationCuratedSpotDto[];
  sampleStays: DestinationSampleStayDto[];
  sampleTransports: DestinationSampleTransportDto[];
  realHotelReferences: OsmHotelReference[];
  relatedDestinations: DestinationListItemDto[];
}

export interface ListDestinationsResponseDto {
  items: DestinationListItemDto[];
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

export interface DestinationsDataClient {
  destination: {
    count(args: Prisma.DestinationCountArgs): Promise<number>;
    findMany(args: Prisma.DestinationFindManyArgs): Promise<unknown[]>;
    findFirst(args: Prisma.DestinationFindFirstArgs): Promise<unknown | null>;
  };
}

const DESTINATION_LIST_SELECT = {
  id: true,
  slug: true,
  name: true,
  state: true,
  region: true,
  category: true,
  secondaryCategories: true,
  summary: true,
  bestMonths: true,
  idealNightsMin: true,
  idealNightsMax: true,
  nearestHubCity: true,
  budgetLowPaise: true,
  budgetMidPaise: true,
  budgetComfortPaise: true,
  budgetNotes: true,
  activities: true,
  lat: true,
  lng: true,
  imageUrl: true,
  imageSourcePage: true,
  imageAttribution: true,
  imageLicense: true,
  imageLicenseUrl: true,
  isFeatured: true,
} satisfies Prisma.DestinationSelect;

export function buildDestinationWhere(
  filters: Pick<
    ListDestinationsQuery,
    "q" | "region" | "category" | "month" | "maxBudgetPaise" | "featuredOnly"
  >
): Prisma.DestinationWhereInput {
  const andConditions: Prisma.DestinationWhereInput[] = [{ isActive: true }];

  if (filters.q) {
    andConditions.push({
      OR: [
        { name: { contains: filters.q, mode: "insensitive" } },
        { state: { contains: filters.q, mode: "insensitive" } },
        { nearestHubCity: { contains: filters.q, mode: "insensitive" } },
        { summary: { contains: filters.q, mode: "insensitive" } },
      ],
    });
  }

  if (filters.region) {
    andConditions.push({ region: filters.region });
  }

  if (filters.category) {
    andConditions.push({
      OR: [
        { category: filters.category },
        { secondaryCategories: { has: filters.category } },
      ],
    });
  }

  if (filters.month) {
    andConditions.push({ bestMonths: { has: filters.month } });
  }

  if (filters.maxBudgetPaise !== undefined) {
    andConditions.push({ budgetLowPaise: { lte: filters.maxBudgetPaise } });
  }

  if (filters.featuredOnly) {
    andConditions.push({ isFeatured: true });
  }

  return andConditions.length === 1 ? andConditions[0]! : { AND: andConditions };
}

export function buildDestinationOrderBy(
  sort: DestinationSortOption
): Prisma.DestinationOrderByWithRelationInput[] {
  switch (sort) {
    case "budget_asc":
      return [{ budgetLowPaise: "asc" }, { name: "asc" }];
    case "budget_desc":
      return [{ budgetLowPaise: "desc" }, { name: "asc" }];
    case "name_asc":
      return [{ name: "asc" }];
    case "featured":
    default:
      return [{ isFeatured: "desc" }, { name: "asc" }];
  }
}

export async function listDestinations(
  query: ListDestinationsQuery,
  prismaClient?: DestinationsDataClient
): Promise<ListDestinationsResponseDto> {
  const prisma = prismaClient ?? (getPrisma() as unknown as DestinationsDataClient);
  const where = buildDestinationWhere(query);
  const orderBy = buildDestinationOrderBy(query.sort);
  const hasFilters = Boolean(
    query.q ||
    query.region ||
    query.category ||
    query.month ||
    query.maxBudgetPaise !== undefined ||
    query.featuredOnly
  );

  const skip = (query.page - 1) * query.pageSize;

  const [totalCount, items, catalogCount] = await Promise.all([
    prisma.destination.count({ where }),
    prisma.destination.findMany({
      where,
      orderBy,
      skip,
      take: query.pageSize,
      select: DESTINATION_LIST_SELECT,
    }),
    hasFilters
      ? prisma.destination.count({ where: { isActive: true } })
      : Promise.resolve<number | null>(null),
  ]);

  const resolvedCatalogCount = catalogCount ?? totalCount;
  const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / query.pageSize);

  return {
    items: items as DestinationListItemDto[],
    totalCount,
    catalogCount: resolvedCatalogCount,
    page: query.page,
    pageSize: query.pageSize,
    totalPages,
    appliedFilters: {
      q: query.q ?? null,
      region: query.region ?? null,
      category: query.category ?? null,
      month: query.month ?? null,
      maxBudgetPaise: query.maxBudgetPaise ?? null,
      featuredOnly: Boolean(query.featuredOnly),
      sort: query.sort,
    },
  };
}

export async function getDestinationBySlug(
  slug: string,
  prismaClient?: DestinationsDataClient
): Promise<DestinationDetailDto> {
  const prisma = prismaClient ?? (getPrisma() as unknown as DestinationsDataClient);

  const row = await prisma.destination.findFirst({
    where: {
      slug,
      isActive: true,
    },
    select: {
      ...DESTINATION_LIST_SELECT,
      description: true,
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
        orderBy: { pricePerNightPaise: "asc" },
        take: 3,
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
        orderBy: { pricePerPersonPaise: "asc" },
        take: 6,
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

  if (!row) {
    throw new AppError(
      404,
      "DESTINATION_NOT_FOUND",
      `Destination '${slug}' could not be found.`
    );
  }

  const typed = row as DestinationListItemDto & {
    description: string;
    curatedSpots: DestinationCuratedSpotDto[];
    sandboxHotels: DestinationSampleStayDto[];
    sandboxTransports: DestinationSampleTransportDto[];
  };

  const relatedRows = await prisma.destination.findMany({
    where: {
      isActive: true,
      slug: { not: slug },
      OR: [{ region: typed.region }, { category: typed.category }],
    },
    orderBy: [{ isFeatured: "desc" }, { name: "asc" }],
    take: 6,
    select: DESTINATION_LIST_SELECT,
  });

  const relatedDestinations = (relatedRows as DestinationListItemDto[])
    .sort((a, b) => {
      const scoreA =
        (a.region === typed.region ? 2 : 0) + (a.category === typed.category ? 1 : 0);
      const scoreB =
        (b.region === typed.region ? 2 : 0) + (b.category === typed.category ? 1 : 0);
      return scoreB - scoreA;
    })
    .slice(0, 3);

  return {
    id: typed.id,
    slug: typed.slug,
    name: typed.name,
    state: typed.state,
    region: typed.region,
    category: typed.category,
    secondaryCategories: typed.secondaryCategories,
    summary: typed.summary,
    description: typed.description,
    bestMonths: typed.bestMonths,
    idealNightsMin: typed.idealNightsMin,
    idealNightsMax: typed.idealNightsMax,
    nearestHubCity: typed.nearestHubCity,
    budgetLowPaise: typed.budgetLowPaise,
    budgetMidPaise: typed.budgetMidPaise,
    budgetComfortPaise: typed.budgetComfortPaise,
    budgetNotes: typed.budgetNotes,
    activities: typed.activities,
    lat: typed.lat,
    lng: typed.lng,
    imageUrl: typed.imageUrl,
    imageSourcePage: typed.imageSourcePage,
    imageAttribution: typed.imageAttribution,
    imageLicense: typed.imageLicense,
    imageLicenseUrl: typed.imageLicenseUrl,
    isFeatured: typed.isFeatured,
    curatedSpots: typed.curatedSpots,
    sampleStays: typed.sandboxHotels,
    sampleTransports: typed.sandboxTransports.map((t) => {
      const airport = t.mode === "FLIGHT" ? resolveAirportByIata(t.arrivalCode) : null;
      const arrivalName = t.arrivalCity ?? typed.name;
      const coords =
        (airport ? { lat: airport.lat, lng: airport.lng } : null) ??
        resolveValidatedHubCoords(arrivalName) ??
        (arrivalName.toLowerCase() === typed.name.toLowerCase()
          ? { lat: typed.lat, lng: typed.lng }
          : null);
      return {
        ...t,
        arrivalAirportName: airport?.name ?? null,
        arrivalCoords: coords,
      };
    }),
    realHotelReferences: getOsmHotelReferencesForSlug(typed.slug),
    relatedDestinations,
  };
}
