import { Router } from "express";
import { env } from "../../config/env.js";
import { resolveSessionMiddleware } from "../../middlewares/auth.js";
import { bffIntegrityMiddleware } from "../../middlewares/bffIntegrity.js";
import { createRateLimitMiddleware } from "../../middlewares/rateLimit.js";
import {
  budgetMatchHandler,
  copilotSuggestHandler,
  generatePlanHandler,
  plannerStatusHandler,
} from "./planner.controller.js";

export const plannerRouter = Router();

const plannerRateLimiter = createRateLimitMiddleware({
  prefix: "planner",
  maxRequests: env.rateLimitPublicMax,
  windowSeconds: env.rateLimitWindowSeconds,
});

plannerRouter.use(bffIntegrityMiddleware);
plannerRouter.use(resolveSessionMiddleware);
plannerRouter.use(plannerRateLimiter);

plannerRouter.get("/status", plannerStatusHandler);
plannerRouter.post("/budget-match", budgetMatchHandler);
plannerRouter.post("/generate", generatePlanHandler);
plannerRouter.post("/copilot", copilotSuggestHandler);
