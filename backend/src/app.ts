import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { AppError, errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import { createRateLimitMiddleware } from "./middlewares/rateLimit.js";
import { requestIdMiddleware } from "./middlewares/requestId.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { bookingsRouter } from "./modules/bookings/bookings.routes.js";
import { destinationsRouter } from "./modules/destinations/destinations.routes.js";
import { savedRouter } from "./modules/destinations/saved.routes.js";
import { discoveryRouter } from "./modules/discovery/discovery.routes.js";
import { paymentsRouter } from "./modules/payments/payments.routes.js";
import { plannerRouter } from "./modules/planner/planner.routes.js";
import { preferencesRouter } from "./modules/preferences/preferences.routes.js";
import { sharedTripsRouter, tripsRouter } from "./modules/trips/trips.routes.js";
import { healthRouter } from "./routes/health.routes.js";

export function createApp(): express.Express {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(requestIdMiddleware);
  app.use(helmet());

  // CORS restricts browser origins only; it is never treated as authentication.
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, "CORS_FORBIDDEN", "Origin is not allowed by CORS."));
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: [
        "Content-Type",
        "X-CSRF-Token",
        "Idempotency-Key",
        "X-BFF-Timestamp",
        "X-BFF-Nonce",
        "X-BFF-Body-SHA256",
        "X-BFF-Signature",
      ],
    })
  );

  app.use(
    express.json({
      limit: "1mb",
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: false }));

  const healthRateLimiter = createRateLimitMiddleware({
    prefix: "health",
    maxRequests: env.rateLimitPublicMax,
    windowSeconds: env.rateLimitWindowSeconds,
  });

  app.use("/api/v1/health", healthRateLimiter, healthRouter);
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/destinations", destinationsRouter);
  app.use("/api/v1/saved", savedRouter);
  app.use("/api/v1/discovery", discoveryRouter);
  app.use("/api/v1/planner", plannerRouter);
  app.use("/api/v1/trips", tripsRouter);
  app.use("/api/v1/bookings", bookingsRouter);
  app.use("/api/v1/payments", paymentsRouter);
  app.use("/api/v1/shared", sharedTripsRouter);
  app.use("/api/v1/preferences", preferencesRouter);
  app.use("/api/v1/admin", adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
