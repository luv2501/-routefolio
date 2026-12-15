import { Router } from "express";
import { env } from "../../config/env.js";
import { bffIntegrityMiddleware } from "../../middlewares/bffIntegrity.js";
import { createRateLimitMiddleware } from "../../middlewares/rateLimit.js";
import {
  discoveryQuoteHandler,
  getDiscoveryHotelDetailHandler,
  getDiscoveryTransportDetailHandler,
  getDiscoveryWeatherHandler,
  listDiscoveryHotelsHandler,
  listDiscoveryTransportsHandler,
  postDiscoveryRouteGeometryHandler,
} from "./discovery.controller.js";

export const discoveryRouter = Router();

const discoveryRateLimiter = createRateLimitMiddleware({
  prefix: "discovery",
  maxRequests: env.rateLimitPublicMax,
  windowSeconds: env.rateLimitWindowSeconds,
});

discoveryRouter.use(bffIntegrityMiddleware);
discoveryRouter.use(discoveryRateLimiter);

discoveryRouter.get("/hotels", listDiscoveryHotelsHandler);
discoveryRouter.get("/hotels/:id", getDiscoveryHotelDetailHandler);
discoveryRouter.get("/transport", listDiscoveryTransportsHandler);
discoveryRouter.get("/transport/:id", getDiscoveryTransportDetailHandler);
discoveryRouter.post("/quote", discoveryQuoteHandler);
discoveryRouter.get("/weather", getDiscoveryWeatherHandler);
discoveryRouter.post("/route-geometry", postDiscoveryRouteGeometryHandler);
