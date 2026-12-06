import { Router } from "express";
import { env } from "../../config/env.js";
import {
  requireAuth,
  requireRole,
  resolveSessionMiddleware,
} from "../../middlewares/auth.js";
import { bffIntegrityMiddleware } from "../../middlewares/bffIntegrity.js";
import { createRateLimitMiddleware } from "../../middlewares/rateLimit.js";
import {
  deletePreferencesHandler,
  getPreferencesHandler,
  updatePreferencesHandler,
} from "./preferences.controller.js";

export const preferencesRouter = Router();

const prefsRateLimiter = createRateLimitMiddleware({
  prefix: "preferences",
  maxRequests: env.rateLimitAuthMax,
  windowSeconds: env.rateLimitWindowSeconds,
});

preferencesRouter.use(bffIntegrityMiddleware);
preferencesRouter.use(resolveSessionMiddleware);
preferencesRouter.use(requireAuth);
preferencesRouter.use(requireRole("USER", "ADMIN", "DEMO_USER"));
preferencesRouter.use(prefsRateLimiter);

preferencesRouter.get("/", getPreferencesHandler);
preferencesRouter.put("/", updatePreferencesHandler);
preferencesRouter.delete("/", deletePreferencesHandler);
