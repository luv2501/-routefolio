import { Router } from "express";
import { env } from "../config/env.js";
import { checkDatabaseHealth } from "../shared/prisma.js";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  const database = await checkDatabaseHealth();
  const isHealthy =
    database.status === "ok" ||
    (!env.isProduction && database.status === "not_configured");

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? "ok" : "degraded",
    service: "routefolio-backend",
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    checks: {
      database,
    },
  });
});
