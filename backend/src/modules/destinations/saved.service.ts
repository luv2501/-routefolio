import type { AuthContext } from "../../middlewares/auth.js";
import { AppError } from "../../middlewares/errorHandler.js";
import { assertNonShowcaseActorId } from "../../shared/ownership.js";
import { getPrisma } from "../../shared/prisma.js";
import type { DestinationListItemDto } from "./destinations.service.js";

export interface SavedDestinationsResponseDto {
  items: Array<DestinationListItemDto & { savedAt: string }>;
  savedIds: string[];
  savedSlugs: string[];
}

export interface SavedDataClient {
  destination: {
    findFirst(args: {
      where: { id: string; isActive: boolean };
      select: { id: true; slug: true };
    }): Promise<{ id: string; slug: string } | null>;
  };
  savedDestination: {
    findMany(args: unknown): Promise<
      Array<{
        createdAt: Date;
        destination: DestinationListItemDto;
      }>
    >;
    upsert(args: unknown): Promise<unknown>;
    deleteMany(args: {
      where: { userId: string; destinationId: string };
    }): Promise<{ count: number }>;
  };
}

const SAVED_DESTINATION_SELECT = {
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
} as const;

export async function listSavedDestinations(
  auth: AuthContext,
  client?: SavedDataClient
): Promise<SavedDestinationsResponseDto> {
  const safeUserId = assertNonShowcaseActorId(auth.userId);
  const prisma = client ?? (getPrisma() as unknown as SavedDataClient);

  const rows = await prisma.savedDestination.findMany({
    where: {
      userId: safeUserId,
      destination: { isActive: true },
    },
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      destination: {
        select: SAVED_DESTINATION_SELECT,
      },
    },
  });

  const items = rows.map((row) => ({
    ...row.destination,
    savedAt: row.createdAt.toISOString(),
  }));

  return {
    items,
    savedIds: items.map((d) => d.id),
    savedSlugs: items.map((d) => d.slug),
  };
}

export async function saveDestinationForActor(
  auth: AuthContext,
  destinationId: string,
  client?: SavedDataClient
): Promise<{ saved: true; destinationId: string; slug: string }> {
  const safeUserId = assertNonShowcaseActorId(auth.userId);
  const prisma = client ?? (getPrisma() as unknown as SavedDataClient);

  const dest = await prisma.destination.findFirst({
    where: { id: destinationId, isActive: true },
    select: { id: true, slug: true },
  });

  if (!dest) {
    throw new AppError(
      404,
      "DESTINATION_NOT_FOUND",
      "The selected destination could not be found."
    );
  }

  await prisma.savedDestination.upsert({
    where: {
      userId_destinationId: {
        userId: safeUserId,
        destinationId: dest.id,
      },
    },
    create: {
      userId: safeUserId,
      destinationId: dest.id,
    },
    update: {},
  });

  return {
    saved: true,
    destinationId: dest.id,
    slug: dest.slug,
  };
}

export async function unsaveDestinationForActor(
  auth: AuthContext,
  destinationId: string,
  client?: SavedDataClient
): Promise<{ saved: false; destinationId: string }> {
  const safeUserId = assertNonShowcaseActorId(auth.userId);
  const prisma = client ?? (getPrisma() as unknown as SavedDataClient);

  await prisma.savedDestination.deleteMany({
    where: {
      userId: safeUserId,
      destinationId,
    },
  });

  return {
    saved: false,
    destinationId,
  };
}
