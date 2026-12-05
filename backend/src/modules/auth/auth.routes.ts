import { Router } from "express";
import { env } from "../../config/env.js";
import { requireAuth, resolveSessionMiddleware } from "../../middlewares/auth.js";
import { bffIntegrityMiddleware } from "../../middlewares/bffIntegrity.js";
import { createRateLimitMiddleware } from "../../middlewares/rateLimit.js";
import { deleteAccountHandler, getMeHandler, logoutHandler } from "./auth.controller.js";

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

authRouter.get("/me", authRateLimiter, requireAuth, getMeHandler);
authRouter.post("/logout", sensitiveRateLimiter, requireAuth, logoutHandler);
authRouter.delete("/account", sensitiveRateLimiter, requireAuth, deleteAccountHandler);
