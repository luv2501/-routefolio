import { Router } from "express";
import { env } from "../../config/env.js";
import { requireAuth, resolveSessionMiddleware } from "../../middlewares/auth.js";
import { bffIntegrityMiddleware } from "../../middlewares/bffIntegrity.js";
import { createRateLimitMiddleware } from "../../middlewares/rateLimit.js";
import {
  createGuestDraftHandler,
  deleteAccountHandler,
  demoOtpRequestHandler,
  demoOtpVerifyHandler,
  getGoogleUrlHandler,
  getMeHandler,
  googleCallbackHandler,
  guestSessionHandler,
  listGuestDraftsHandler,
  logoutHandler,
  rotateSessionHandler,
} from "./auth.controller.js";

export const authRouter = Router();

const authRateLimiter = createRateLimitMiddleware({
  prefix: "auth",
  maxRequests: env.rateLimitAuthMax,
  windowSeconds: env.rateLimitWindowSeconds,
});

const sensitiveRateLimiter = createRateLimitMiddleware({
  prefix: "auth_sensitive",
  maxRequests: env.rateLimitSensitiveMax,
  windowSeconds: env.rateLimitWindowSeconds,
});

authRouter.use(bffIntegrityMiddleware);
authRouter.use(resolveSessionMiddleware);

// Google OAuth 2.0 + OIDC
authRouter.get("/google/url", authRateLimiter, getGoogleUrlHandler);
authRouter.post("/google/callback", sensitiveRateLimiter, googleCallbackHandler);

// Isolated Demo Mobile OTP (no real SMS)
authRouter.post("/demo-otp/request", sensitiveRateLimiter, demoOtpRequestHandler);
authRouter.post("/demo-otp/verify", sensitiveRateLimiter, demoOtpVerifyHandler);

// Guest session & guest trip drafts (48h TTL)
authRouter.post("/guest/session", authRateLimiter, guestSessionHandler);
authRouter.get("/guest/drafts", authRateLimiter, listGuestDraftsHandler);
authRouter.post("/guest/drafts", authRateLimiter, createGuestDraftHandler);

// Authenticated session operations
authRouter.get("/me", authRateLimiter, requireAuth, getMeHandler);
authRouter.post(
  "/session/rotate",
  sensitiveRateLimiter,
  requireAuth,
  rotateSessionHandler
);
authRouter.post("/logout", sensitiveRateLimiter, requireAuth, logoutHandler);
authRouter.delete("/account", sensitiveRateLimiter, requireAuth, deleteAccountHandler);
