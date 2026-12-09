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
  createTripHandler,
  createTripShareHandler,
  deleteTripHandler,
  getSharedTripHandler,
  getTripHandler,
  listTripsHandler,
  revokeTripShareHandler,
  tripAiSuggestHandler,
  tripApplySuggestionHandler,
  updateTripHandler,
} from "./trips.controller.js";

export const tripsRouter = Router();

const tripsRateLimiter = createRateLimitMiddleware({
  prefix: "trips",
  maxRequests: env.rateLimitAuthMax,
  windowSeconds: env.rateLimitWindowSeconds,
});

tripsRouter.use(bffIntegrityMiddleware);
tripsRouter.use(resolveSessionMiddleware);
tripsRouter.use(requireAuth);
tripsRouter.use(requireRole("USER", "ADMIN", "DEMO_USER"));
tripsRouter.use(tripsRateLimiter);

tripsRouter.get("/", listTripsHandler);
tripsRouter.post("/", createTripHandler);
tripsRouter.get("/:tripId", getTripHandler);
tripsRouter.patch("/:tripId", updateTripHandler);
tripsRouter.delete("/:tripId", deleteTripHandler);
tripsRouter.post("/:tripId/ai-suggest", tripAiSuggestHandler);
tripsRouter.post("/:tripId/apply-suggestion", tripApplySuggestionHandler);
tripsRouter.post("/:tripId/share", createTripShareHandler);
tripsRouter.delete("/:tripId/share", revokeTripShareHandler);

export const sharedTripsRouter = Router();

const sharedRateLimiter = createRateLimitMiddleware({
  prefix: "shared_trips",
  maxRequests: env.rateLimitPublicMax,
  windowSeconds: env.rateLimitWindowSeconds,
});

sharedTripsRouter.use(bffIntegrityMiddleware);
sharedTripsRouter.use(sharedRateLimiter);
sharedTripsRouter.get("/:shareToken", getSharedTripHandler);
