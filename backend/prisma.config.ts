import "dotenv/config";
import { defineConfig } from "prisma/config";

// Neon PostgreSQL requires a direct (unpooled) connection for Prisma CLI DDL
// migrations, while runtime Express queries use the pooled `-pooler` DATABASE_URL.
const cliDatasourceUrl =
  process.env.DIRECT_URL || process.env.DATABASE_URL || "";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: cliDatasourceUrl,
  },
});
