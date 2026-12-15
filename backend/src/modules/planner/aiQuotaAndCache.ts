import crypto from "node:crypto";
import { env } from "../../config/env.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { AuthContext } from "../../middlewares/auth.js";
import { logger } from "../../shared/logger.js";
import { getPrisma } from "../../shared/prisma.js";
import { assertNonShowcaseActorId } from "../../shared/ownership.js";
import {
  incrementRateLimitCounter,
  type RateLimitResult,
} from "../../shared/stateStore.js";

export type QuotaCheckReason =
  | "ACTOR_RPM_EXCEEDED"
  | "ACTOR_DAILY_EXCEEDED"
  | "GLOBAL_RPM_EXCEEDED"
  | "GLOBAL_DAILY_EXCEEDED";

export interface AiQuotaDecision {
  allowed: boolean;
  reason?: QuotaCheckReason;
  actorKey: string;
  actorRpmRemaining: number;
  actorDailyRemaining: number;
  globalRpmRemaining: number;
  globalDailyRemaining: number;
}

export interface PlannerCacheStore {
  get(cacheKey: string): Promise<unknown | null>;
  set(cacheKey: string, payload: unknown, ttlSeconds: number): Promise<void>;
}

export type RateCounterFn = (
  bucketKey: string,
  windowSeconds: number
) => Promise<RateLimitResult>;

const testCacheMap = new Map<string, { payload: unknown; expiresAtMs: number }>();

function stableSortJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => stableSortJson(item));
  }
  if (value !== null && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      const entry = obj[key];
      if (entry !== undefined) {
        sorted[key] = stableSortJson(entry);
      }
    }
    return sorted;
  }
  return value;
}

export function hashPlannerPayload(payload: unknown): string {
  const canonical = JSON.stringify(stableSortJson(payload));
  return crypto.createHash("sha256").update(canonical, "utf8").digest("hex").slice(0, 32);
}

/**
 * Resolves a stable quota identity per authenticated user, isolated demo account,
 * or anonymous guest token/IP hash.
 */
export function resolveQuotaActorKey(params: {
  auth?: AuthContext;
  guestToken?: string;
  clientIp?: string;
}): string {
  if (params.auth) {
    const safeUserId = assertNonShowcaseActorId(params.auth.userId);
    const kind = params.auth.isDemo ? "demo" : "user";
    return `${kind}:${safeUserId}`;
  }
  if (params.guestToken && params.guestToken.trim().length > 0) {
    const hash = crypto
      .createHash("sha256")
      .update(params.guestToken.trim(), "utf8")
      .digest("hex")
      .slice(0, 20);
    return `guest:${hash}`;
  }
  const ipHash = crypto
    .createHash("sha256")
    .update(params.clientIp || "unknown", "utf8")
    .digest("hex")
    .slice(0, 20);
  return `anon:${ipHash}`;
}

/**
 * Builds cache keys strictly adhering to actor isolation & consent rules:
 * - Opted-in user/demo caches start with `ai:v1:actor:{user|demo}:{userId}:v{prefVersion}:`
 *   so `preferences.service.ts` automatically invalidates them on consent/pref changes.
 * - Guests and unconsented users share only neutral `ai:v1:public:` cache keys.
 */
export function buildPlannerCacheKey(params: {
  auth?: AuthContext;
  optInConsent: boolean;
  prefVersion: number;
  operation: "budget_match" | "generate_plan" | "copilot_suggest";
  normalizedContext: unknown;
}): string {
  const digest = hashPlannerPayload(params.normalizedContext);

  if (params.auth && params.optInConsent) {
    const safeUserId = assertNonShowcaseActorId(params.auth.userId);
    const actorType = params.auth.isDemo ? "demo" : "user";
    return `ai:v1:actor:${actorType}:${safeUserId}:v${params.prefVersion}:${params.operation}:${digest}`;
  }

  return `ai:v1:public:${params.operation}:${digest}`;
}

export function createDefaultPlannerCacheStore(): PlannerCacheStore {
  return {
    async get(cacheKey: string): Promise<unknown | null> {
      if (!env.databaseUrl) {
        const entry = testCacheMap.get(cacheKey);
        if (!entry || entry.expiresAtMs <= Date.now()) {
          testCacheMap.delete(cacheKey);
          return null;
        }
        return entry.payload;
      }

      const prisma = getPrisma();
      const row = await prisma.aiResponseCache.findUnique({
        where: { cacheKey },
        select: { payload: true, expiresAt: true },
      });
      if (!row || row.expiresAt <= new Date()) {
        return null;
      }
      return row.payload;
    },

    async set(cacheKey: string, payload: unknown, ttlSeconds: number): Promise<void> {
      const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
      if (!env.databaseUrl) {
        testCacheMap.set(cacheKey, {
          payload,
          expiresAtMs: expiresAt.getTime(),
        });
        return;
      }

      const prisma = getPrisma();
      await prisma.aiResponseCache.upsert({
        where: { cacheKey },
        create: {
          cacheKey,
          payload: payload as Prisma.InputJsonValue,
          expiresAt,
        },
        update: {
          payload: payload as Prisma.InputJsonValue,
          expiresAt,
        },
      });
    },
  };
}

function currentUtcDateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Checks per-actor and global AI RPM/daily quotas before invoking an external LLM.
 * Never throws on store failure; fails safely into deterministic fallback.
 */
export async function checkAndConsumeAiQuota(params: {
  actorKey: string;
  counterFn?: RateCounterFn;
  limits?: {
    actorRpm: number;
    actorDaily: number;
    globalRpm: number;
    globalDaily: number;
  };
}): Promise<AiQuotaDecision> {
  const countFn = params.counterFn ?? incrementRateLimitCounter;
  const limits = params.limits ?? {
    actorRpm: env.aiActorRpmQuota,
    actorDaily: env.aiActorDailyQuota,
    globalRpm: env.aiGlobalRpmQuota,
    globalDaily: env.aiGlobalDailyQuota,
  };
  const day = currentUtcDateStamp();

  try {
    const [actorRpm, actorDaily, globalRpm, globalDaily] = await Promise.all([
      countFn(`ai_actor_rpm:${params.actorKey}`, 60),
      countFn(`ai_actor_daily:${params.actorKey}:${day}`, 86_400),
      countFn(`ai_global_rpm`, 60),
      countFn(`ai_global_daily:${day}`, 86_400),
    ]);

    const actorRpmRemaining = Math.max(0, limits.actorRpm - actorRpm.count);
    const actorDailyRemaining = Math.max(0, limits.actorDaily - actorDaily.count);
    const globalRpmRemaining = Math.max(0, limits.globalRpm - globalRpm.count);
    const globalDailyRemaining = Math.max(0, limits.globalDaily - globalDaily.count);

    let reason: QuotaCheckReason | undefined;
    if (actorRpm.count > limits.actorRpm) {
      reason = "ACTOR_RPM_EXCEEDED";
    } else if (actorDaily.count > limits.actorDaily) {
      reason = "ACTOR_DAILY_EXCEEDED";
    } else if (globalRpm.count > limits.globalRpm) {
      reason = "GLOBAL_RPM_EXCEEDED";
    } else if (globalDaily.count > limits.globalDaily) {
      reason = "GLOBAL_DAILY_EXCEEDED";
    }

    return {
      allowed: !reason,
      reason,
      actorKey: params.actorKey,
      actorRpmRemaining,
      actorDailyRemaining,
      globalRpmRemaining,
      globalDailyRemaining,
    };
  } catch (error) {
    logger.warn("AI quota counter unavailable; failing safe to deterministic mode", {
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    return {
      allowed: false,
      reason: "GLOBAL_RPM_EXCEEDED",
      actorKey: params.actorKey,
      actorRpmRemaining: 0,
      actorDailyRemaining: 0,
      globalRpmRemaining: 0,
      globalDailyRemaining: 0,
    };
  }
}

export function resetTestPlannerCache(): void {
  testCacheMap.clear();
}
