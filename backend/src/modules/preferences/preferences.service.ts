import type { AuthContext } from "../../middlewares/auth.js";
import { assertNonShowcaseActorId } from "../../shared/ownership.js";
import { getPrisma } from "../../shared/prisma.js";

export interface PreferencesPayload {
  optInConsent: boolean;
  stayTier: "BUDGET" | "BALANCED" | "COMFORT";
  transportMode: "ANY" | "FLIGHT" | "TRAIN" | "BUS";
  pace: "RELAXED" | "BALANCED" | "FAST";
  interests: string[];
}

export interface PreferencesResponse extends PreferencesPayload {
  version: number;
  updatedAt: string | null;
}

const DEFAULT_PREFERENCES: PreferencesResponse = {
  optInConsent: false,
  stayTier: "BALANCED",
  transportMode: "ANY",
  pace: "BALANCED",
  interests: [],
  version: 1,
  updatedAt: null,
};

function actorCachePrefix(auth: AuthContext): string {
  const actorType = auth.isDemo ? "demo" : "user";
  return `ai:v1:actor:${actorType}:${auth.userId}:`;
}

export async function getActorPreferences(
  auth: AuthContext
): Promise<PreferencesResponse> {
  const safeUserId = assertNonShowcaseActorId(auth.userId);
  const prisma = getPrisma();
  const row = await prisma.userPreference.findUnique({
    where: { userId: safeUserId },
  });

  if (!row || !row.optInConsent) {
    return {
      ...DEFAULT_PREFERENCES,
      version: row?.version ?? 1,
      updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
    };
  }

  return {
    optInConsent: true,
    stayTier: row.stayTier,
    transportMode: (row.transportMode as PreferencesPayload["transportMode"]) ?? "ANY",
    pace: (row.pace as PreferencesPayload["pace"]) ?? "BALANCED",
    interests: row.interests,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function updateActorPreferences(
  auth: AuthContext,
  input: PreferencesPayload
): Promise<PreferencesResponse> {
  const safeUserId = assertNonShowcaseActorId(auth.userId);
  const prisma = getPrisma();
  const cachePrefix = actorCachePrefix(auth);

  const normalizedInterests = input.optInConsent
    ? [
        ...new Set(input.interests.map((t) => t.trim().toLowerCase()).filter(Boolean)),
      ].slice(0, 10)
    : [];

  const updated = await prisma.$transaction(async (tx) => {
    const saved = input.optInConsent
      ? await tx.userPreference.upsert({
          where: { userId: safeUserId },
          create: {
            userId: safeUserId,
            optInConsent: true,
            stayTier: input.stayTier,
            transportMode: input.transportMode,
            pace: input.pace,
            interests: normalizedInterests,
            version: 1,
          },
          update: {
            optInConsent: true,
            stayTier: input.stayTier,
            transportMode: input.transportMode,
            pace: input.pace,
            interests: normalizedInterests,
            version: { increment: 1 },
          },
        })
      : await tx.userPreference.upsert({
          where: { userId: safeUserId },
          create: {
            userId: safeUserId,
            optInConsent: false,
            stayTier: "BALANCED",
            transportMode: "ANY",
            pace: "BALANCED",
            interests: [],
            version: 1,
          },
          update: {
            optInConsent: false,
            stayTier: "BALANCED",
            transportMode: "ANY",
            pace: "BALANCED",
            interests: [],
            version: { increment: 1 },
          },
        });

    // Invalidate actor-isolated AI cache entries whenever preferences/consent change
    await tx.aiResponseCache.deleteMany({
      where: { cacheKey: { startsWith: cachePrefix } },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: safeUserId,
        actorIsDemo: auth.isDemo,
        action: input.optInConsent
          ? "PREFERENCES_UPDATED"
          : "PREFERENCES_CONSENT_REVOKED",
        resourceType: "user_preferences",
        resourceId: saved.id,
        metadata: { version: saved.version, optInConsent: saved.optInConsent },
      },
    });

    return saved;
  });

  if (!updated.optInConsent) {
    return {
      ...DEFAULT_PREFERENCES,
      version: updated.version,
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  return {
    optInConsent: true,
    stayTier: updated.stayTier,
    transportMode: updated.transportMode as PreferencesPayload["transportMode"],
    pace: updated.pace as PreferencesPayload["pace"],
    interests: updated.interests,
    version: updated.version,
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function wipeActorPreferences(
  auth: AuthContext
): Promise<PreferencesResponse> {
  return updateActorPreferences(auth, {
    optInConsent: false,
    stayTier: "BALANCED",
    transportMode: "ANY",
    pace: "BALANCED",
    interests: [],
  });
}
