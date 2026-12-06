import { Router } from "express";
import { env } from "../../config/env.js";
import { requireAdmin, resolveSessionMiddleware } from "../../middlewares/auth.js";
import { bffIntegrityMiddleware } from "../../middlewares/bffIntegrity.js";
import { createRateLimitMiddleware } from "../../middlewares/rateLimit.js";

export const adminRouter = Router();

const adminRateLimiter = createRateLimitMiddleware({
  prefix: "admin",
  maxRequests: env.rateLimitAuthMax,
  windowSeconds: env.rateLimitWindowSeconds,
});

adminRouter.use(bffIntegrityMiddleware);
adminRouter.use(resolveSessionMiddleware);
adminRouter.use(...requireAdmin);
adminRouter.use(adminRateLimiter);

/** Minimal RBAC verification endpoint for admin-only access checks. */
adminRouter.get("/ping", (req, res) => {
  res.status(200).json({
    ok: true,
    scope: "admin",
    adminUserId: req.auth?.userId ?? null,
    role: req.auth?.role ?? null,
  });
});
