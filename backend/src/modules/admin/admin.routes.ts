import { Router } from "express";
import { env } from "../../config/env.js";
import { requireAdmin, resolveSessionMiddleware } from "../../middlewares/auth.js";
import { bffIntegrityMiddleware } from "../../middlewares/bffIntegrity.js";
import { createRateLimitMiddleware } from "../../middlewares/rateLimit.js";
import { createAdminController } from "./admin.controller.js";
import type { AdminServiceDeps } from "./admin.service.js";

export function createAdminRouter(deps?: AdminServiceDeps): Router {
  const router = Router();
  const controller = createAdminController(deps);

  const adminRateLimiter = createRateLimitMiddleware({
    prefix: "admin",
    maxRequests: env.rateLimitAuthMax,
    windowSeconds: env.rateLimitWindowSeconds,
  });

  router.use(bffIntegrityMiddleware);
  router.use(resolveSessionMiddleware);
  router.use(...requireAdmin);
  router.use(adminRateLimiter);

  router.get("/ping", controller.ping);
  router.get("/overview", controller.overview);
  router.get("/bookings", controller.listBookings);
  router.post("/bookings/:bookingId/status", controller.updateBookingStatus);
  router.get("/inventory", controller.listInventory);
  router.patch("/inventory/:type/:id", controller.updateInventory);
  router.get("/audit-logs", controller.listAuditLogs);

  return router;
}

export const adminRouter = createAdminRouter();
