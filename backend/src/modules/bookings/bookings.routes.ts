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
  cancelBookingHandler,
  createBookingHandler,
  getBookingHandler,
  listBookingsHandler,
} from "./bookings.controller.js";

export const bookingsRouter = Router();

const bookingsRateLimiter = createRateLimitMiddleware({
  prefix: "bookings",
  maxRequests: env.rateLimitAuthMax,
  windowSeconds: env.rateLimitWindowSeconds,
});

bookingsRouter.use(bffIntegrityMiddleware);
bookingsRouter.use(resolveSessionMiddleware);
bookingsRouter.use(requireAuth);
bookingsRouter.use(requireRole("USER", "ADMIN", "DEMO_USER"));
bookingsRouter.use(bookingsRateLimiter);

bookingsRouter.post("/", createBookingHandler);
bookingsRouter.get("/", listBookingsHandler);
bookingsRouter.get("/:bookingId", getBookingHandler);
bookingsRouter.post("/:bookingId/cancel", cancelBookingHandler);
