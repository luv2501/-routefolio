import type { NextFunction, Request, Response } from "express";
import { logger } from "../shared/logger.js";
import { incrementRateLimitCounter } from "../shared/stateStore.js";
import { AppError } from "./errorHandler.js";

export interface RateLimitOptions {
  prefix: string;
  maxRequests: number;
  windowSeconds: number;
  keyFn?: (req: Request) => string;
}

function defaultClientKey(req: Request): string {
  const actorId = req.auth?.userId;
  if (actorId) return `user:${actorId}`;
  const forwarded = req.header("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || req.ip || "unknown";
  return `ip:${ip}`;
}

export function createRateLimitMiddleware(options: RateLimitOptions) {
  const { prefix, maxRequests, windowSeconds, keyFn } = options;

  return async function rateLimitMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const subject = keyFn ? keyFn(req) : defaultClientKey(req);
      const bucketKey = `${prefix}:${subject}`;
      const result = await incrementRateLimitCounter(bucketKey, windowSeconds);

      const remaining = Math.max(0, maxRequests - result.count);
      const resetEpochSeconds = Math.ceil(result.resetAt.getTime() / 1000);
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((result.resetAt.getTime() - Date.now()) / 1000)
      );

      res.setHeader("X-RateLimit-Limit", String(maxRequests));
      res.setHeader("X-RateLimit-Remaining", String(remaining));
      res.setHeader("X-RateLimit-Reset", String(resetEpochSeconds));

      if (result.count > maxRequests) {
        res.setHeader("Retry-After", String(retryAfterSeconds));
        next(
          new AppError(
            429,
            "RATE_LIMITED",
            "Too many requests. Please slow down and try again shortly."
          )
        );
        return;
      }

      next();
    } catch (error) {
      logger.warn("Rate limiter store unavailable; bypassing limit check", {
        prefix,
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      next();
    }
  };
}
