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
  listSavedHandler,
  saveDestinationHandler,
  unsaveDestinationHandler,
} from "./saved.controller.js";

export const savedRouter = Router();

const savedRateLimiter = createRateLimitMiddleware({
  prefix: "saved",
  maxRequests: env.rateLimitAuthMax,
  windowSeconds: env.rateLimitWindowSeconds,
});

savedRouter.use(bffIntegrityMiddleware);
savedRouter.use(resolveSessionMiddleware);
savedRouter.use(requireAuth);
savedRouter.use(requireRole("USER", "ADMIN", "DEMO_USER"));
savedRouter.use(savedRateLimiter);

savedRouter.get("/", listSavedHandler);
savedRouter.post("/:destinationId", saveDestinationHandler);
savedRouter.delete("/:destinationId", unsaveDestinationHandler);
