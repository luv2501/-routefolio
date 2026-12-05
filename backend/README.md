# Routefolio. — Backend (`Express + TypeScript + Prisma Modular Monolith`)

REST API backend for **Routefolio.** (*"Carving routes, creating memories."*).

## Architecture
- `prisma/` — Prisma 7 PostgreSQL schema (`schema.prisma`), initial migration (`migrations/`), scalable regional catalog shards (`prisma/data/destinations/*.json`), deterministic sandbox hotel/transport generator, and idempotent `seed.ts`
- `prisma.config.ts` — Prisma 7 datasource & migration configuration (`DIRECT_URL` for DDL migrations; `-pooler` `DATABASE_URL` for runtime queries via `@prisma/adapter-pg`)
- `src/config/` — Zod-validated environment configuration & startup security guardrails
- `src/middlewares/` — Request ID tracking, centralized error & 404 handlers
- `src/shared/` — Structured credential-redacting logger & singleton Prisma client (`prisma.ts`)
- `src/routes/` — Core system routes (`GET /api/v1/health`)
- `src/modules/` — 9 modular domain boundaries (`auth`, `preferences`, `destinations`, `planner`, `trips`, `discovery`, `bookings`, `payments`, `admin`)

## Scripts
```bash
npm run dev               # Start watch server with tsx
npm run typecheck         # Run strict TypeScript check (tsc --noEmit)
npm run build             # Generate Prisma Client & compile TypeScript to dist/
npm start                 # Run compiled production server (node dist/server.js)
npm test                  # Run backend unit & catalog invariant tests
npm run db:validate       # Validate prisma/schema.prisma
npm run db:generate       # Regenerate Prisma Client into src/generated/prisma
npm run db:migrate:deploy # Apply tracked migrations using DIRECT_URL
npm run db:seed           # Run idempotent 100-destination + sandbox inventory seed
```
