import { Router } from "express";
import { env } from "../../config/env.js";
import { bffIntegrityMiddleware } from "../../middlewares/bffIntegrity.js";
import { createRateLimitMiddleware } from "../../middlewares/rateLimit.js";
import {
  getDestinationBySlugHandler,
  listDestinationsHandler,
} from "./destinations.controller.js";

export const destinationsRouter = Router();

const destinationsRateLimiter = createRateLimitMiddleware({
  prefix: "destinations",
  maxRequests: env.rateLimitPublicMax,
  windowSeconds: env.rateLimitWindowSeconds,
});

destinationsRouter.use(bffIntegrityMiddleware);
destinationsRouter.use(destinationsRateLimiter);

destinationsRouter.get("/", listDestinationsHandler);
destinationsRouter.get("/:slug", getDestinationBySlugHandler);
