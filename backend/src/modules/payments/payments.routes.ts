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
  createPaymentOrderHandler,
  simulatePaymentHandler,
} from "./payments.controller.js";

export const paymentsRouter = Router();

const paymentsRateLimiter = createRateLimitMiddleware({
  prefix: "payments",
  maxRequests: env.rateLimitAuthMax,
  windowSeconds: env.rateLimitWindowSeconds,
});

paymentsRouter.use(bffIntegrityMiddleware);
paymentsRouter.use(resolveSessionMiddleware);
paymentsRouter.use(requireAuth);
paymentsRouter.use(requireRole("USER", "ADMIN", "DEMO_USER"));
paymentsRouter.use(paymentsRateLimiter);

paymentsRouter.post("/orders", createPaymentOrderHandler);
paymentsRouter.post("/orders/:orderId/simulate", simulatePaymentHandler);
