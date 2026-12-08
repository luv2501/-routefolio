import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { loadCuratedDestinations } from "../prisma/data/catalog-loader.js";
import {
  buildSandboxHotelsForDestination,
  buildSandboxTransportsForDestination,
} from "../prisma/data/sandbox-inventory.js";
import {
  destinationSlugParamsSchema,
  listDestinationsQuerySchema,
} from "../src/modules/destinations/destinations.schema.js";
import type { DestinationsDataClient } from "../src/modules/destinations/destinations.service.js";
import { computeBffSignature, sha256Hex } from "../src/shared/hmac.js";

const TEST_BFF_SECRET = "test-destinations-bff-secret-minimum-32-chars";

function createCatalogDataClient(): DestinationsDataClient {
  const catalog = loadCuratedDestinations().map((item, idx) => ({
    ...item,
    id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
    isActive: true,
    curatedSpots: item.spots.map((spot, sIdx) => ({
      id: `00000000-0000-4000-9000-${String(idx * 10 + sIdx + 1).padStart(12, "0")}`,
      slug: spot.slug,
      name: spot.name,
      category: spot.category,
      description: spot.description,
      defaultDurationMins: spot.defaultDurationMins,
      lat: spot.lat,
      lng: spot.lng,
      sourceUrl: spot.sourceUrl ?? null,
    })),
    sandboxHotels: buildSandboxHotelsForDestination(item).map((h, hIdx) => ({
      id: `10000000-0000-4000-8000-${String(idx * 10 + hIdx + 1).padStart(12, "0")}`,
      code: h.code,
      name: h.name,
      tier: h.tier,
      locality: h.locality,
      pricePerNightPaise: h.pricePerNightPaise,
      amenities: h.amenities,
      isSandbox: h.isSandbox,
    })),
    sandboxTransports: buildSandboxTransportsForDestination(item).map((tr, tIdx) => ({
      id: `20000000-0000-4000-8000-${String(idx * 20 + tIdx + 1).padStart(12, "0")}`,
      code: tr.code,
      originCity: tr.originCity,
      mode: tr.mode,
      carrierName: tr.carrierName,
      departureTime: tr.departureTime,
      durationMins: tr.durationMins,
      pricePerPersonPaise: tr.pricePerPersonPaise,
      isSandbox: tr.isSandbox,
    })),
  }));

  function matchesCondition(
    row: (typeof catalog)[number],
    cond: Record<string, unknown>
  ): boolean {
    if ("isActive" in cond && row.isActive !== cond.isActive) return false;
    if ("region" in cond && row.region !== cond.region) return false;
    if ("isFeatured" in cond && row.isFeatured !== cond.isFeatured) return false;
    if ("slug" in cond && typeof cond.slug === "object" && cond.slug !== null) {
      const notSlug = (cond.slug as { not?: string }).not;
      if (notSlug && row.slug === notSlug) return false;
    }
    if (
      "budgetLowPaise" in cond &&
      typeof cond.budgetLowPaise === "object" &&
      cond.budgetLowPaise !== null
    ) {
      const lte = (cond.budgetLowPaise as { lte?: number }).lte;
      if (lte !== undefined && row.budgetLowPaise > lte) return false;
    }
    if (
      "bestMonths" in cond &&
      typeof cond.bestMonths === "object" &&
      cond.bestMonths !== null
    ) {
      const hasMonth = (cond.bestMonths as { has?: string }).has;
      if (hasMonth && !row.bestMonths.includes(hasMonth)) return false;
    }
    if (
      "OR" in cond &&
      Array.isArray(cond.OR) &&
      !cond.OR.some((branch) => matchesCondition(row, branch as Record<string, unknown>))
    ) {
      return false;
    }
    if (
      "AND" in cond &&
      Array.isArray(cond.AND) &&
      !cond.AND.every((branch) =>
        matchesCondition(row, branch as Record<string, unknown>)
      )
    ) {
      return false;
    }
    if ("category" in cond && row.category !== cond.category) return false;
    if (
      "secondaryCategories" in cond &&
      typeof cond.secondaryCategories === "object" &&
      cond.secondaryCategories !== null
    ) {
      const hasCat = (cond.secondaryCategories as { has?: string }).has;
      if (
        hasCat &&
        !row.secondaryCategories.includes(
          hasCat as (typeof row.secondaryCategories)[number]
        )
      ) {
        return false;
      }
    }
    for (const field of ["name", "state", "nearestHubCity", "summary"] as const) {
      const clause = cond[field] as { contains?: string } | undefined;
      if (
        clause?.contains &&
        !row[field].toLowerCase().includes(clause.contains.toLowerCase())
      ) {
        return false;
      }
    }
    return true;
  }

  return {
    destination: {
      async count(args) {
        const where = (args.where ?? {}) as Record<string, unknown>;
        return catalog.filter((row) => matchesCondition(row, where)).length;
      },
      async findMany(args) {
        const where = (args.where ?? {}) as Record<string, unknown>;
        const filtered = catalog.filter((row) => matchesCondition(row, where));
        const orderByList = Array.isArray(args.orderBy) ? args.orderBy : [];
        const sorted = [...filtered].sort((a, b) => {
          for (const clause of orderByList) {
            if ("isFeatured" in clause && a.isFeatured !== b.isFeatured) {
              return clause.isFeatured === "desc"
                ? Number(b.isFeatured) - Number(a.isFeatured)
                : Number(a.isFeatured) - Number(b.isFeatured);
            }
            if ("budgetLowPaise" in clause && a.budgetLowPaise !== b.budgetLowPaise) {
              return clause.budgetLowPaise === "asc"
                ? a.budgetLowPaise - b.budgetLowPaise
                : b.budgetLowPaise - a.budgetLowPaise;
            }
            if ("name" in clause) {
              return clause.name === "asc"
                ? a.name.localeCompare(b.name)
                : b.name.localeCompare(a.name);
            }
          }
          return 0;
        });

        const skip = args.skip ?? 0;
        const take = args.take ?? sorted.length;
        return sorted.slice(skip, skip + take);
      },
      async findFirst(args) {
        const where = (args.where ?? {}) as { slug?: string; isActive?: boolean };
        return (
          catalog.find(
            (row) => row.slug === where.slug && row.isActive === (where.isActive ?? true)
          ) ?? null
        );
      },
    },
  };
}

test("Destination query and slug Zod schemas normalize defaults and reject invalid values", () => {
  const defaults = listDestinationsQuerySchema.parse({});
  assert.equal(defaults.page, 1);
  assert.equal(defaults.pageSize, 12);
  assert.equal(defaults.sort, "featured");
  assert.equal(defaults.region, undefined);
  assert.equal(defaults.category, undefined);

  const normalized = listDestinationsQuerySchema.parse({
    q: "  kerala ",
    region: "all",
    category: "mountains",
    month: "oct",
    maxBudgetPaise: "1500000",
    featuredOnly: "true",
    sort: "budget_asc",
    page: "2",
    pageSize: "24",
  });
  assert.equal(normalized.q, "kerala");
  assert.equal(normalized.region, undefined);
  assert.equal(normalized.category, "MOUNTAINS");
  assert.equal(normalized.month, "Oct");
  assert.equal(normalized.maxBudgetPaise, 1500000);
  assert.equal(normalized.featuredOnly, true);
  assert.equal(normalized.sort, "budget_asc");
  assert.equal(normalized.page, 2);
  assert.equal(normalized.pageSize, 24);

  assert.throws(() => listDestinationsQuerySchema.parse({ category: "MARS" }));
  assert.throws(() => listDestinationsQuerySchema.parse({ region: "ANTARCTICA" }));
  assert.throws(() => listDestinationsQuerySchema.parse({ maxBudgetPaise: "-500" }));
  assert.throws(() => listDestinationsQuerySchema.parse({ page: "0" }));
  assert.throws(() => listDestinationsQuerySchema.parse({ pageSize: "250" }));

  assert.equal(destinationSlugParamsSchema.parse({ slug: "jaipur" }).slug, "jaipur");
  assert.throws(() => destinationSlugParamsSchema.parse({ slug: "../secrets" }));
  assert.throws(() => destinationSlugParamsSchema.parse({ slug: "Jaipur" }));
});

test("listDestinations filters, sorts, and paginates across all 100 catalog destinations with integer paise", async () => {
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = "";
  process.env.BFF_SHARED_SECRET = TEST_BFF_SECRET;

  const { buildDestinationOrderBy, buildDestinationWhere, listDestinations } =
    await import("../src/modules/destinations/destinations.service.js");
  const client = createCatalogDataClient();

  const initial = await listDestinations(listDestinationsQuerySchema.parse({}), client);
  assert.equal(initial.catalogCount, 100);
  assert.equal(initial.totalCount, 100);
  assert.equal(initial.page, 1);
  assert.equal(initial.pageSize, 12);
  assert.equal(initial.totalPages, 9);
  assert.equal(initial.items.length, 12);
  assert.ok(initial.items.every((item) => item.isFeatured));

  for (const item of initial.items) {
    assert.ok(Number.isInteger(item.budgetLowPaise));
    assert.ok(Number.isInteger(item.budgetMidPaise));
    assert.ok(Number.isInteger(item.budgetComfortPaise));
    assert.ok(item.budgetLowPaise <= item.budgetMidPaise);
    assert.ok(item.budgetMidPaise <= item.budgetComfortPaise);
    assert.ok(item.imageUrl.startsWith("https://"));
  }

  // Secondary category matching (Manali is primary MOUNTAINS, secondary NATURE)
  const natureRes = await listDestinations(
    listDestinationsQuerySchema.parse({ category: "NATURE", pageSize: 100 }),
    client
  );
  assert.ok(natureRes.items.some((item) => item.slug === "manali"));
  assert.equal(natureRes.catalogCount, 100);

  // Region + Budget ceiling + Ascending budget sort
  const affordableSouth = await listDestinations(
    listDestinationsQuerySchema.parse({
      region: "SOUTH",
      maxBudgetPaise: "1100000",
      sort: "budget_asc",
      pageSize: 50,
    }),
    client
  );
  assert.ok(affordableSouth.totalCount > 0);
  for (let i = 0; i < affordableSouth.items.length; i += 1) {
    const item = affordableSouth.items[i]!;
    assert.equal(item.region, "SOUTH");
    assert.ok(item.budgetLowPaise <= 1100000);
    if (i > 0) {
      assert.ok(
        affordableSouth.items[i - 1]!.budgetLowPaise <= item.budgetLowPaise,
        "Expected budget_asc ordering"
      );
    }
  }

  // Build where/order helpers directly
  const descending = buildDestinationOrderBy("budget_desc");
  assert.deepEqual(descending[0], { budgetLowPaise: "desc" });
  const emptyWhere = buildDestinationWhere({});
  assert.deepEqual(emptyWhere, { isActive: true });
});

test("getDestinationBySlug returns curated spots and sandbox samples or throws 404 DESTINATION_NOT_FOUND", async () => {
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = "";
  process.env.BFF_SHARED_SECRET = TEST_BFF_SECRET;

  const { AppError } = await import("../src/middlewares/errorHandler.js");
  const { getDestinationBySlug } =
    await import("../src/modules/destinations/destinations.service.js");
  const client = createCatalogDataClient();
  const detail = await getDestinationBySlug("srinagar", client);
  assert.equal(detail.slug, "srinagar");
  assert.ok(detail.description.length > 20);
  assert.ok(detail.curatedSpots.length >= 2);
  assert.equal(detail.sampleStays.length, 3);
  assert.ok(detail.sampleStays.every((s) => s.isSandbox === true));
  assert.ok(detail.sampleTransports.length >= 1);
  assert.ok(detail.sampleTransports.every((t) => t.isSandbox === true));
  assert.equal(detail.relatedDestinations.length, 3);
  assert.ok(detail.relatedDestinations.every((r) => r.slug !== detail.slug));
  assert.ok(
    detail.relatedDestinations.every(
      (r) => r.region === detail.region || r.category === detail.category
    )
  );

  await assert.rejects(
    () => getDestinationBySlug("non-existent-city", client),
    (err: unknown) =>
      err instanceof AppError &&
      err.statusCode === 404 &&
      err.code === "DESTINATION_NOT_FOUND"
  );
});

test("Express destinations routes enforce BFF HMAC integrity and strict Zod query/param validation", async () => {
  const prevSecret = process.env.BFF_SHARED_SECRET;
  const prevDbUrl = process.env.DATABASE_URL;
  const prevNodeEnv = process.env.NODE_ENV;

  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = "";
  process.env.BFF_SHARED_SECRET = TEST_BFF_SECRET;

  const { createApp } = await import("../src/app.js");
  const { env } = await import("../src/config/env.js");
  const { resetInMemoryStateForTests } = await import("../src/shared/stateStore.js");
  resetInMemoryStateForTests();
  const signingSecret = env.bffSharedSecret ?? TEST_BFF_SECRET;

  const app = createApp();
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const unsigned = await fetch(`${baseUrl}/api/v1/destinations`);
    assert.equal(unsigned.status, 401);
    const unsignedBody = (await unsigned.json()) as { error: { code: string } };
    assert.equal(unsignedBody.error.code, "BFF_INTEGRITY_MISSING");

    const badPath = "/api/v1/destinations?category=UNKNOWN_CAT";
    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = crypto.randomUUID();
    const bodyHash = sha256Hex("");
    const sig = computeBffSignature(signingSecret, {
      timestamp: ts,
      nonce,
      method: "GET",
      path: badPath,
      bodySha256: bodyHash,
    });

    const invalidQueryRes = await fetch(`${baseUrl}${badPath}`, {
      headers: {
        "X-BFF-Timestamp": ts,
        "X-BFF-Nonce": nonce,
        "X-BFF-Body-SHA256": bodyHash,
        "X-BFF-Signature": sig,
      },
    });
    assert.equal(invalidQueryRes.status, 400);
    const invalidQueryJson = (await invalidQueryRes.json()) as {
      error: { code: string };
    };
    assert.equal(invalidQueryJson.error.code, "VALIDATION_ERROR");

    const badSlugPath = "/api/v1/destinations/Invalid_Upper";
    const ts2 = String(Math.floor(Date.now() / 1000));
    const nonce2 = crypto.randomUUID();
    const sig2 = computeBffSignature(signingSecret, {
      timestamp: ts2,
      nonce: nonce2,
      method: "GET",
      path: badSlugPath,
      bodySha256: bodyHash,
    });

    const invalidSlugRes = await fetch(`${baseUrl}${badSlugPath}`, {
      headers: {
        "X-BFF-Timestamp": ts2,
        "X-BFF-Nonce": nonce2,
        "X-BFF-Body-SHA256": bodyHash,
        "X-BFF-Signature": sig2,
      },
    });
    assert.equal(invalidSlugRes.status, 400);

    // /api/v1/saved requires authenticated session even when BFF signature is valid
    const ts3 = String(Math.floor(Date.now() / 1000));
    const nonce3 = crypto.randomUUID();
    const sig3 = computeBffSignature(signingSecret, {
      timestamp: ts3,
      nonce: nonce3,
      method: "GET",
      path: "/api/v1/saved",
      bodySha256: bodyHash,
    });
    const unauthSavedRes = await fetch(`${baseUrl}/api/v1/saved`, {
      headers: {
        "X-BFF-Timestamp": ts3,
        "X-BFF-Nonce": nonce3,
        "X-BFF-Body-SHA256": bodyHash,
        "X-BFF-Signature": sig3,
      },
    });
    assert.equal(unauthSavedRes.status, 401);
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDbUrl;
    if (prevSecret === undefined) delete process.env.BFF_SHARED_SECRET;
    else process.env.BFF_SHARED_SECRET = prevSecret;
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

test("saved destinations service enforces actor isolation, rejects showcase actors, and persists idempotently", async () => {
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = "";
  process.env.BFF_SHARED_SECRET = TEST_BFF_SECRET;

  const { listSavedDestinations, saveDestinationForActor, unsaveDestinationForActor } =
    await import("../src/modules/destinations/saved.service.js");
  const { SHOWCASE_FIXTURE_USER_ID } = await import("../src/shared/ownership.js");
  const { AppError } = await import("../src/middlewares/errorHandler.js");

  const catalog = loadCuratedDestinations();
  const sampleDest = {
    ...catalog[0]!,
    id: "00000000-0000-4000-8000-000000000001",
    isActive: true,
  };
  const savedRows = new Map<
    string,
    { createdAt: Date; userId: string; destId: string }
  >();

  const mockClient = {
    destination: {
      async findFirst(args: { where: { id: string; isActive: boolean } }) {
        if (args.where.id === sampleDest.id && args.where.isActive) {
          return { id: sampleDest.id, slug: sampleDest.slug };
        }
        return null;
      },
    },
    savedDestination: {
      async findMany(args: unknown) {
        const where = (args as { where: { userId: string } }).where;
        return Array.from(savedRows.values())
          .filter((r) => r.userId === where.userId)
          .map((r) => ({ createdAt: r.createdAt, destination: sampleDest }));
      },
      async upsert(args: unknown) {
        const key = (
          args as {
            where: { userId_destinationId: { userId: string; destinationId: string } };
          }
        ).where.userId_destinationId;
        const mapKey = `${key.userId}:${key.destinationId}`;
        if (!savedRows.has(mapKey)) {
          savedRows.set(mapKey, {
            createdAt: new Date(),
            userId: key.userId,
            destId: key.destinationId,
          });
        }
        return {};
      },
      async deleteMany(args: { where: { userId: string; destinationId: string } }) {
        const existed = savedRows.delete(
          `${args.where.userId}:${args.where.destinationId}`
        );
        return { count: existed ? 1 : 0 };
      },
    },
  };

  const actorA = {
    sessionId: "sess-a",
    userId: "11111111-1111-4111-8111-111111111111",
    role: "USER" as const,
    isDemo: false,
    displayName: "Traveler A",
    email: "a@example.com",
    demoExpiresAt: null,
    sessionExpiresAt: new Date(Date.now() + 3600_000),
  };
  const actorB = {
    ...actorA,
    sessionId: "sess-b",
    userId: "22222222-2222-4222-8222-222222222222",
    displayName: "Traveler B",
  };

  await assert.rejects(() =>
    listSavedDestinations({ ...actorA, userId: SHOWCASE_FIXTURE_USER_ID }, mockClient)
  );

  await assert.rejects(
    () =>
      saveDestinationForActor(actorA, "99999999-9999-4999-8999-999999999999", mockClient),
    (err: unknown) => err instanceof AppError && err.statusCode === 404
  );

  await saveDestinationForActor(actorA, sampleDest.id, mockClient);
  await saveDestinationForActor(actorA, sampleDest.id, mockClient);

  const listA = await listSavedDestinations(actorA, mockClient);
  const listB = await listSavedDestinations(actorB, mockClient);
  assert.equal(listA.items.length, 1);
  assert.equal(listA.savedSlugs[0], sampleDest.slug);
  assert.equal(listB.items.length, 0);

  await unsaveDestinationForActor(actorA, sampleDest.id, mockClient);
  const afterRemoveA = await listSavedDestinations(actorA, mockClient);
  assert.equal(afterRemoveA.items.length, 0);
});
