import { env } from "../config/env.js";
import { logger } from "./logger.js";
import { getPrisma } from "./prisma.js";

export type StoreBackend = "redis" | "postgres" | "memory";

export interface RateLimitResult {
  count: number;
  resetAt: Date;
  backend: StoreBackend;
}

// Local in-memory maps used strictly when running isolated unit tests without DB/Redis
const memoryNonces = new Map<string, number>();
const memoryCounters = new Map<string, { count: number; expiresAtMs: number }>();
const memoryEphemeral = new Map<string, { payload: string; expiresAtMs: number }>();

function hasUpstashConfig(): boolean {
  return Boolean(env.upstashRedisRestUrl && env.upstashRedisRestToken);
}

async function runUpstashCommand<T>(command: Array<string | number>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(env.upstashRedisRestUrl!, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.upstashRedisRestToken!}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Upstash HTTP ${res.status}`);
    }
    const payload = (await res.json()) as { result?: T; error?: string };
    if (payload.error) {
      throw new Error(`Upstash error: ${payload.error}`);
    }
    return payload.result as T;
  } finally {
    clearTimeout(timer);
  }
}

async function runUpstashPipeline(
  commands: Array<Array<string | number>>
): Promise<Array<{ result?: unknown; error?: string }>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(`${env.upstashRedisRestUrl!}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.upstashRedisRestToken!}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Upstash pipeline HTTP ${res.status}`);
    }
    return (await res.json()) as Array<{ result?: unknown; error?: string }>;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Atomically marks a BFF nonce as used for `ttlSeconds`.
 * Returns `true` only on first use; `false` on replay.
 */
export async function consumeNonceOnce(
  nonce: string,
  ttlSeconds: number
): Promise<boolean> {
  const key = `bff_nonce:${nonce}`;

  if (hasUpstashConfig()) {
    try {
      const result = await runUpstashCommand<string | null>([
        "SET",
        key,
        "1",
        "NX",
        "EX",
        ttlSeconds,
      ]);
      return result === "OK";
    } catch (error) {
      logger.warn("Upstash nonce check failed; falling back to PostgreSQL", {
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (env.databaseUrl) {
    const prisma = getPrisma();
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

    await prisma.$executeRaw`
      DELETE FROM "rate_limit_and_nonces"
      WHERE "key" = ${key} AND "expires_at" <= NOW()
    `;

    const inserted = await prisma.$queryRaw<Array<{ key: string }>>`
      INSERT INTO "rate_limit_and_nonces" ("key", "count", "expires_at")
      VALUES (${key}, 1, ${expiresAt})
      ON CONFLICT ("key") DO NOTHING
      RETURNING "key"
    `;

    return inserted.length === 1;
  }

  if (env.nodeEnv === "test") {
    const now = Date.now();
    for (const [k, exp] of memoryNonces.entries()) {
      if (exp <= now) memoryNonces.delete(k);
    }
    if (memoryNonces.has(key)) {
      return false;
    }
    memoryNonces.set(key, now + ttlSeconds * 1000);
    return true;
  }

  throw new Error(
    "Neither Upstash Redis nor PostgreSQL is configured for nonce anti-replay."
  );
}

/**
 * Atomically increments a sliding-window counter in Upstash Redis, with
 * automatic failover to PostgreSQL `rate_limit_and_nonces`.
 */
export async function incrementRateLimitCounter(
  bucketKey: string,
  windowSeconds: number
): Promise<RateLimitResult> {
  const key = `rl:${bucketKey}`;

  if (hasUpstashConfig()) {
    try {
      const responses = await runUpstashPipeline([
        ["INCR", key],
        ["TTL", key],
      ]);
      const count = Number(responses[0]?.result ?? 1);
      let ttl = Number(responses[1]?.result ?? -1);
      if (ttl < 0) {
        await runUpstashCommand(["EXPIRE", key, windowSeconds]);
        ttl = windowSeconds;
      }
      return {
        count,
        resetAt: new Date(Date.now() + ttl * 1000),
        backend: "redis",
      };
    } catch (error) {
      logger.warn("Upstash rate limit failed; falling back to PostgreSQL", {
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (env.databaseUrl) {
    const prisma = getPrisma();
    const nextExpiry = new Date(Date.now() + windowSeconds * 1000);
    const rows = await prisma.$queryRaw<Array<{ count: number; expires_at: Date }>>`
      INSERT INTO "rate_limit_and_nonces" ("key", "count", "expires_at")
      VALUES (${key}, 1, ${nextExpiry})
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "rate_limit_and_nonces"."expires_at" <= NOW() THEN 1
          ELSE "rate_limit_and_nonces"."count" + 1
        END,
        "expires_at" = CASE
          WHEN "rate_limit_and_nonces"."expires_at" <= NOW() THEN EXCLUDED."expires_at"
          ELSE "rate_limit_and_nonces"."expires_at"
        END
      RETURNING "count", "expires_at"
    `;

    const row = rows[0];
    return {
      count: Number(row?.count ?? 1),
      resetAt: row?.expires_at ? new Date(row.expires_at) : nextExpiry,
      backend: "postgres",
    };
  }

  const now = Date.now();
  const current = memoryCounters.get(key);
  if (!current || current.expiresAtMs <= now) {
    const expiresAtMs = now + windowSeconds * 1000;
    memoryCounters.set(key, { count: 1, expiresAtMs });
    return {
      count: 1,
      resetAt: new Date(expiresAtMs),
      backend: "memory",
    };
  }
  current.count += 1;
  return {
    count: current.count,
    resetAt: new Date(current.expiresAtMs),
    backend: "memory",
  };
}

/**
 * Stores a short-lived JSON payload in Upstash Redis or Neon PostgreSQL (`ai_response_cache`)
 * for OAuth PKCE/state transactions without requiring Redis.
 */
export async function setEphemeralJson(
  key: string,
  value: unknown,
  ttlSeconds: number
): Promise<void> {
  const serialized = JSON.stringify(value);

  if (hasUpstashConfig()) {
    try {
      await runUpstashCommand(["SET", key, serialized, "EX", ttlSeconds]);
      return;
    } catch (error) {
      logger.warn("Upstash setEphemeralJson failed; falling back to PostgreSQL", {
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (env.databaseUrl) {
    const prisma = getPrisma();
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    await prisma.$executeRaw`
      INSERT INTO "ai_response_cache" ("cache_key", "payload", "expires_at")
      VALUES (${key}, ${serialized}::jsonb, ${expiresAt})
      ON CONFLICT ("cache_key") DO UPDATE SET
        "payload" = EXCLUDED."payload",
        "expires_at" = EXCLUDED."expires_at"
    `;
    return;
  }

  if (env.nodeEnv === "test") {
    memoryEphemeral.set(key, {
      payload: serialized,
      expiresAtMs: Date.now() + ttlSeconds * 1000,
    });
    return;
  }

  throw new Error(
    "Neither Upstash Redis nor PostgreSQL is configured for ephemeral state."
  );
}

/**
 * Atomically retrieves and deletes a short-lived JSON payload so OAuth state
 * transactions can only be consumed once.
 */
export async function consumeEphemeralJsonOnce<T>(key: string): Promise<T | null> {
  if (hasUpstashConfig()) {
    try {
      const raw = await runUpstashCommand<string | null>(["GETDEL", key]);
      if (raw) {
        return JSON.parse(raw) as T;
      }
      // Fall through to check PostgreSQL in case write happened during failover
    } catch (error) {
      logger.warn("Upstash consumeEphemeralJsonOnce failed; falling back to PostgreSQL", {
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (env.databaseUrl) {
    const prisma = getPrisma();
    const rows = await prisma.$queryRaw<Array<{ payload: unknown }>>`
      DELETE FROM "ai_response_cache"
      WHERE "cache_key" = ${key} AND "expires_at" > NOW()
      RETURNING "payload"
    `;
    if (rows.length === 0) return null;
    const rawPayload = rows[0]?.payload;
    if (typeof rawPayload === "string") {
      return JSON.parse(rawPayload) as T;
    }
    return rawPayload as T;
  }

  if (env.nodeEnv === "test") {
    const entry = memoryEphemeral.get(key);
    memoryEphemeral.delete(key);
    if (!entry || entry.expiresAtMs <= Date.now()) {
      return null;
    }
    return JSON.parse(entry.payload) as T;
  }

  throw new Error(
    "Neither Upstash Redis nor PostgreSQL is configured for ephemeral state."
  );
}

export function resetInMemoryStateForTests(): void {
  memoryNonces.clear();
  memoryCounters.clear();
  memoryEphemeral.clear();
}
