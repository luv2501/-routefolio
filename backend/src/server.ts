import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./shared/logger.js";
import { disconnectPrisma } from "./shared/prisma.js";

const app = createApp();

const server = app.listen(env.port, () => {
  logger.info("Routefolio backend server started", {
    port: env.port,
    environment: env.nodeEnv,
  });
});

function shutdown(signal: string): void {
  logger.info("Shutdown signal received", { signal });
  server.close(async () => {
    try {
      await disconnectPrisma();
    } catch (error) {
      logger.warn("Error closing Prisma connection pool", {
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    }
    logger.info("HTTP server closed gracefully");
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
