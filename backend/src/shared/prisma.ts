import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { env } from "../config/env.js";
import { PrismaClient } from "../generated/prisma/client.js";
import { normalizePostgresSslUrl } from "./dbUrl.js";
import { logger } from "./logger.js";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  pgPool?: pg.Pool;
};

function createPrismaClient(): PrismaClient {
  if (!env.databaseUrl) {
    throw new Error(
      "DATABASE_URL is not configured. Add Neon PostgreSQL connection strings in backend/.env."
    );
  }

  const pool =
    globalForPrisma.pgPool ??
    new pg.Pool({
      connectionString: normalizePostgresSslUrl(env.databaseUrl),
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
    });

  const adapter = new PrismaPg(pool);
  const client = new PrismaClient({ adapter });

  if (!env.isProduction) {
    globalForPrisma.pgPool = pool;
    globalForPrisma.prisma = client;
  }

  return client;
}

export function getPrisma(): PrismaClient {
  if (globalForPrisma.prisma) {
    return globalForPrisma.prisma;
  }
  return createPrismaClient();
}

export interface DatabaseHealthStatus {
  status: "ok" | "not_configured" | "error";
  latencyMs?: number;
}

export async function checkDatabaseHealth(): Promise<DatabaseHealthStatus> {
  if (!env.databaseUrl) {
    return { status: "not_configured" };
  }

  const startedAt = Date.now();
  try {
    const prisma = getPrisma();
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: "ok",
      latencyMs: Date.now() - startedAt,
    };
  } catch (error) {
    logger.warn("Database health check failed", {
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    return {
      status: "error",
      latencyMs: Date.now() - startedAt,
    };
  }
}

export async function disconnectPrisma(): Promise<void> {
  if (globalForPrisma.prisma) {
    await globalForPrisma.prisma.$disconnect();
    globalForPrisma.prisma = undefined;
  }
  if (globalForPrisma.pgPool) {
    await globalForPrisma.pgPool.end();
    globalForPrisma.pgPool = undefined;
  }
}
