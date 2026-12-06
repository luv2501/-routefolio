import crypto from "node:crypto";
import { env } from "../../config/env.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../middlewares/errorHandler.js";
import {
  generateOpaqueToken,
  hashOpaqueToken,
  timingSafeEqualHex,
} from "../../shared/hmac.js";
import { assertNonShowcaseActorId } from "../../shared/ownership.js";
import { getPrisma } from "../../shared/prisma.js";

function getGuestTokenSecret(): string {
  if (!env.bffSharedSecret) {
    throw new AppError(
      503,
      "BFF_CONFIG_MISSING",
      "BFF shared secret is required for guest draft tokens."
    );
  }
  return crypto
    .createHmac("sha256", env.bffSharedSecret)
    .update("routefolio:guest-draft-v1")
    .digest("hex");
}

export function issueSignedGuestDraftToken(): {
  token: string;
  expiresAt: Date;
} {
  const rawId = generateOpaqueToken(24);
  const sig = crypto
    .createHmac("sha256", getGuestTokenSecret())
    .update(rawId)
    .digest("hex");
  const expiresAt = new Date(Date.now() + env.guestDraftTtlHours * 60 * 60 * 1000);
  return { token: `${rawId}.${sig}`, expiresAt };
}

export function verifySignedGuestDraftToken(token?: string | null): boolean {
  if (!token) return false;
  const parts = token.trim().split(".");
  if (parts.length !== 2) return false;
  const [rawId, sig] = parts;
  if (!rawId || !sig || rawId.length < 16) return false;
  const expected = crypto
    .createHmac("sha256", getGuestTokenSecret())
    .update(rawId)
    .digest("hex");
  return timingSafeEqualHex(expected, sig);
}

/**
 * Lazily sweeps expired demo accounts, guest trip drafts, OTP challenges,
 * expired sessions, and expired cache/rate-limit entries without external cron.
 */
export async function cleanupExpiredAuthArtifacts(): Promise<void> {
  const prisma = getPrisma();
  const now = new Date();
  await Promise.all([
    prisma.demoOtpChallenge.deleteMany({
      where: { expiresAt: { lte: now } },
    }),
    prisma.trip.deleteMany({
      where: { userId: null, guestExpiresAt: { lte: now } },
    }),
    prisma.user.deleteMany({
      where: { isDemo: true, demoExpiresAt: { lte: now } },
    }),
    prisma.session.deleteMany({
      where: { expiresAt: { lte: now } },
    }),
    prisma.rateLimitAndNonce.deleteMany({
      where: { expiresAt: { lte: now } },
    }),
    prisma.aiResponseCache.deleteMany({
      where: { expiresAt: { lte: now } },
    }),
  ]);
}

export interface CreateGuestDraftInput {
  guestDraftToken: string;
  destinationSlug: string;
  originCity: string;
  startDate: string;
  endDate: string;
  travelersCount: number;
  planningMode: "DESTINATION_FIRST" | "BUDGET_FIRST";
  estStayTravelPaise: number;
}

export async function createGuestTripDraft(input: CreateGuestDraftInput) {
  if (!verifySignedGuestDraftToken(input.guestDraftToken)) {
    throw new AppError(
      401,
      "GUEST_TOKEN_INVALID",
      "Invalid or expired guest session token."
    );
  }

  const start = new Date(`${input.startDate}T00:00:00.000Z`);
  const end = new Date(`${input.endDate}T00:00:00.000Z`);
  const diffDays = Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
  if (!Number.isFinite(diffDays) || diffDays < 1 || diffDays > 21) {
    throw new AppError(
      400,
      "INVALID_TRIP_DATES",
      "Trip endDate must be 1 to 21 nights after startDate."
    );
  }

  const prisma = getPrisma();
  const destination = await prisma.destination.findUnique({
    where: { slug: input.destinationSlug },
    select: { id: true, name: true, summary: true, lat: true, lng: true, isActive: true },
  });
  if (!destination || !destination.isActive) {
    throw new AppError(404, "DESTINATION_NOT_FOUND", "Destination not found.");
  }

  const guestDraftTokenHash = hashOpaqueToken(input.guestDraftToken);
  const guestExpiresAt = new Date(Date.now() + env.guestDraftTtlHours * 60 * 60 * 1000);

  const created = await prisma.trip.create({
    data: {
      userId: null,
      guestDraftTokenHash,
      guestExpiresAt,
      destinationId: destination.id,
      originCity: input.originCity,
      startDate: start,
      endDate: end,
      nights: diffDays,
      travelersCount: input.travelersCount,
      planningMode: input.planningMode,
      estStayTravelPaise: input.estStayTravelPaise,
      days: {
        create: Array.from({ length: diffDays + 1 }, (_, i) => ({
          dayNumber: i + 1,
          tripDate: new Date(start.getTime() + i * 24 * 60 * 60 * 1000),
        })),
      },
    },
    select: {
      id: true,
      originCity: true,
      startDate: true,
      endDate: true,
      nights: true,
      travelersCount: true,
      planningMode: true,
      estStayTravelPaise: true,
      guestExpiresAt: true,
      destination: { select: { slug: true, name: true, state: true } },
    },
  });

  return created;
}

export async function listGuestTripDrafts(guestDraftToken: string) {
  if (!verifySignedGuestDraftToken(guestDraftToken)) {
    return [];
  }
  const prisma = getPrisma();
  const now = new Date();
  return prisma.trip.findMany({
    where: {
      userId: null,
      guestDraftTokenHash: hashOpaqueToken(guestDraftToken),
      guestExpiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      originCity: true,
      startDate: true,
      endDate: true,
      nights: true,
      travelersCount: true,
      planningMode: true,
      estStayTravelPaise: true,
      guestExpiresAt: true,
      destination: { select: { slug: true, name: true, state: true } },
    },
  });
}

/**
 * Atomically claims ONLY unowned, unexpired trips bound to the caller's verified
 * guest draft token inside an authentication transaction.
 */
export async function attachGuestDraftsToUser(
  tx: Prisma.TransactionClient,
  userId: string,
  guestDraftToken?: string | null
): Promise<number> {
  const safeUserId = assertNonShowcaseActorId(userId);
  if (!verifySignedGuestDraftToken(guestDraftToken)) {
    return 0;
  }

  const now = new Date();
  const result = await tx.trip.updateMany({
    where: {
      userId: null,
      guestDraftTokenHash: hashOpaqueToken(guestDraftToken!),
      guestExpiresAt: { gt: now },
    },
    data: {
      userId: safeUserId,
      guestDraftTokenHash: null,
      guestExpiresAt: null,
    },
  });

  return result.count;
}
