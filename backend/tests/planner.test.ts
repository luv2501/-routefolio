import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { loadCuratedDestinations } from "../prisma/data/catalog-loader.js";
import {
  buildSandboxHotelsForDestination,
  buildSandboxTransportsForDestination,
} from "../prisma/data/sandbox-inventory.js";
import type { AuthContext } from "../src/middlewares/auth.js";
import {
  buildWhitelistedBudgetMatchContext,
  containsPiiSignals,
  scrubPiiText,
} from "../src/modules/planner/aiPrivacy.js";
import type { PlannerCacheStore } from "../src/modules/planner/aiQuotaAndCache.js";
import { computeStayAndTravelEstimate } from "../src/modules/planner/planner.estimator.js";
import {
  budgetMatchRequestSchema,
  generatePlanRequestSchema,
} from "../src/modules/planner/planner.schema.js";
import type {
  DestinationWithInventoryRow,
  PlannerDataClient,
} from "../src/modules/planner/planner.service.js";
import { computeBffSignature, sha256Hex } from "../src/shared/hmac.js";

const TEST_BFF_SECRET = "test-planner-bff-secret-minimum-32-chars-01";
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "";
process.env.BFF_SHARED_SECRET = TEST_BFF_SECRET;

function createSeededCatalogPlannerClient(): {
  rows: DestinationWithInventoryRow[];
  dataClient: PlannerDataClient;
} {
  const rows: DestinationWithInventoryRow[] = loadCuratedDestinations().map(
    (item, idx) => ({
      id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
      slug: item.slug,
      name: item.name,
      state: item.state,
      region: item.region,
      category: item.category,
      secondaryCategories: item.secondaryCategories,
      summary: item.summary,
      bestMonths: item.bestMonths,
      idealNightsMin: item.idealNightsMin,
      idealNightsMax: item.idealNightsMax,
      nearestHubCity: item.nearestHubCity,
      budgetLowPaise: item.budgetLowPaise,
      budgetMidPaise: item.budgetMidPaise,
      budgetComfortPaise: item.budgetComfortPaise,
      budgetNotes: item.budgetNotes,
      activities: item.activities,
      lat: item.lat,
      lng: item.lng,
      imageUrl: item.imageUrl,
      imageSourcePage: item.imageSourcePage,
      imageAttribution: item.imageAttribution,
      imageLicense: item.imageLicense,
      imageLicenseUrl: item.imageLicenseUrl,
      isFeatured: item.isFeatured,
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
        isSandbox: true,
      })),
      sandboxTransports: buildSandboxTransportsForDestination(item).map((tr, tIdx) => ({
        id: `20000000-0000-4000-8000-${String(idx * 10 + tIdx + 1).padStart(12, "0")}`,
        code: tr.code,
        originCity: tr.originCity,
        mode: tr.mode,
        carrierName: tr.carrierName,
        departureTime: tr.departureTime,
        durationMins: tr.durationMins,
        pricePerPersonPaise: tr.pricePerPersonPaise,
        isSandbox: true,
      })),
    })
  );

  const dataClient: PlannerDataClient = {
    destination: {
      async findMany(args) {
        const whereJson = JSON.stringify(args.where ?? {});
        return rows.filter((row) => {
          if (
            whereJson.includes("BEACHES") &&
            row.category !== "BEACHES" &&
            !row.secondaryCategories.includes("BEACHES")
          ) {
            return false;
          }
          if (whereJson.includes("SOUTH") && row.region !== "SOUTH") {
            return false;
          }
          return true;
        });
      },
      async findFirst(args) {
        const where = args.where as { slug?: string } | undefined;
        return rows.find((row) => row.slug === where?.slug) ?? null;
      },
    },
  };

  return { rows, dataClient };
}

function createMemoryCacheStore(): {
  store: PlannerCacheStore;
  keys: string[];
} {
  const map = new Map<string, { payload: unknown; exp: number }>();
  const keys: string[] = [];
  return {
    keys,
    store: {
      async get(cacheKey) {
        const hit = map.get(cacheKey);
        if (!hit || hit.exp <= Date.now()) return null;
        return hit.payload;
      },
      async set(cacheKey, payload, ttlSeconds) {
        if (!keys.includes(cacheKey)) keys.push(cacheKey);
        map.set(cacheKey, { payload, exp: Date.now() + ttlSeconds * 1000 });
      },
    },
  };
}

function makeAuth(overrides?: Partial<AuthContext>): AuthContext {
  return {
    sessionId: "sess-1",
    userId: "11111111-1111-4111-8111-111111111111",
    role: "USER",
    isDemo: false,
    displayName: "Aarav Sharma",
    email: "aarav.sharma@example.com",
    demoExpiresAt: null,
    sessionExpiresAt: new Date(Date.now() + 3600_000),
    ...overrides,
  };
}

test("Planner schemas reject invalid date ranges, over-long durations, and non-integer paise", () => {
  const badBudget = budgetMatchRequestSchema.safeParse({
    originCity: "Delhi",
    budgetPaise: 25000.5,
    nights: 3,
  });
  assert.equal(badBudget.success, false);

  const badDates = generatePlanRequestSchema.safeParse({
    destinationSlug: "munnar",
    originCity: "Bengaluru",
    startDate: "2026-12-20",
    endDate: "2026-12-20",
    travelersCount: 2,
  });
  assert.equal(badDates.success, false);

  const tooLong = generatePlanRequestSchema.safeParse({
    destinationSlug: "munnar",
    originCity: "Bengaluru",
    startDate: "2026-12-01",
    endDate: "2026-12-20",
    travelersCount: 2,
  });
  assert.equal(tooLong.success, false);

  const valid = generatePlanRequestSchema.safeParse({
    destinationSlug: "munnar",
    originCity: "Bengaluru",
    startDate: "2026-12-10",
    endDate: "2026-12-13",
    travelersCount: 2,
  });
  assert.equal(valid.success, true);
});

test("Stay and transport estimator computes integer paise breakdowns strictly from sandbox inventory", () => {
  const { rows } = createSeededCatalogPlannerClient();
  const munnar = rows.find((r) => r.slug === "munnar");
  assert.ok(munnar);

  const estimate = computeStayAndTravelEstimate({
    destination: munnar,
    hotels: munnar.sandboxHotels,
    transports: munnar.sandboxTransports,
    originCity: "Bengaluru",
    nights: 3,
    travelersCount: 3, // requires 2 rooms
    stayTier: "BALANCED",
    transportMode: "TRAIN",
  });

  assert.equal(estimate.currency, "INR");
  assert.equal(estimate.budgetScope, "STAY_AND_INTERCITY_TRANSIT_ONLY");
  assert.equal(estimate.rooms, 2);
  assert.equal(Number.isInteger(estimate.staySubtotalPaise), true);
  assert.equal(Number.isInteger(estimate.transportSubtotalPaise), true);
  assert.equal(
    estimate.estStayTravelPaise,
    estimate.staySubtotalPaise + estimate.transportSubtotalPaise
  );
  assert.equal(estimate.sampleHotel.tier, "BALANCED");
  assert.equal(estimate.sampleTransport.mode, "TRAIN");
  assert.equal(
    estimate.sampleTransport.roundTripPerPersonPaise,
    estimate.sampleTransport.oneWayPerPersonPaise * 2
  );
  assert.equal(
    estimate.transportSubtotalPaise,
    estimate.sampleTransport.roundTripPerPersonPaise * 3
  );
  assert.equal(estimate.isSandbox, true);
});

test("Zero-PII guard scrubs contact identifiers and blocks prompts containing raw PII", async () => {
  const { AiProviderError, GeminiPlannerProvider } =
    await import("../src/modules/planner/aiProvider.js");
  assert.equal(
    containsPiiSignals("Plan trip for traveller@example.com from Delhi"),
    true
  );
  assert.equal(containsPiiSignals("Call +91 9876543210 on arrival"), true);
  assert.equal(
    scrubPiiText("Contact user@example.com or 9876543210").includes("example.com"),
    false
  );

  const provider = new GeminiPlannerProvider({
    apiKey: "test-key",
    fetchFn: async () => {
      throw new Error("Should not hit network when PII guard blocks");
    },
  });

  const ctx = buildWhitelistedBudgetMatchContext({
    originCity: "Bengaluru",
    budgetPaise: 3_500_000,
    nights: 3,
    travelersCount: 2,
    month: "Nov",
    category: null,
    region: null,
    effectivePrefs: {
      stayTier: "BALANCED",
      transportMode: "TRAIN",
      pace: "RELAXED",
      interests: ["mountains"],
    },
    candidates: [
      {
        slug: "munnar",
        name: "Munnar",
        state: "Kerala",
        region: "SOUTH",
        category: "MOUNTAINS",
        bestMonths: ["Oct", "Nov", "Dec"],
        idealNightsMin: 2,
        idealNightsMax: 4,
        estStayTravelPaise: 1_800_000,
        withinBudget: true,
        activities: ["Tea trails"],
        summary: "Misty tea hills",
      },
    ],
  });

  // Inject forbidden email post-build to test defense-in-depth gate
  (ctx.constraints as unknown as Record<string, string>).originCity = "leak@example.com";

  await assert.rejects(
    () => provider.recommendBudgetDestinations(ctx),
    (err: unknown) => err instanceof AiProviderError && err.code === "PII_GUARD_BLOCKED"
  );
});

test("Gemini provider validates structured JSON, retries once on malformed JSON, and filters hallucinated slugs", async () => {
  const { GeminiPlannerProvider } = await import("../src/modules/planner/aiProvider.js");
  const { matchDestinationsByBudget } =
    await import("../src/modules/planner/planner.service.js");
  let capturedHeaders: Record<string, string> = {};
  let capturedBody = "";
  let callCount = 0;

  const mockFetch: typeof fetch = async (_url, init) => {
    callCount += 1;
    capturedHeaders = (init?.headers as Record<string, string>) ?? {};
    capturedBody = String(init?.body ?? "");

    if (callCount === 1) {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: "{not valid json" }],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    recommendations: [
                      {
                        slug: "munnar",
                        whyRecommended:
                          "Munnar offers pleasant hill weather in November well within your stay and rail estimate.",
                        highlights: ["Tea gardens", "Eravikulam view"],
                      },
                      {
                        slug: "fabricated-atlantis",
                        whyRecommended:
                          "Fake hallucinated place that must be filtered out.",
                        highlights: ["None"],
                      },
                    ],
                  }),
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  const { dataClient } = createSeededCatalogPlannerClient();
  const { store } = createMemoryCacheStore();
  const gemini = new GeminiPlannerProvider({
    apiKey: "free-tier-mock-key",
    model: "gemini-3.5-flash-lite",
    fetchFn: mockFetch,
  });

  const actor = makeAuth();
  const res = await matchDestinationsByBudget(
    {
      input: {
        originCity: "Bengaluru",
        budgetPaise: 3_500_000,
        nights: 3,
        travelersCount: 2,
        month: "Nov",
        maxResults: 4,
      },
      auth: actor,
    },
    {
      dataClient,
      primaryProvider: gemini,
      cacheStore: store,
      counterFn: async () => ({
        count: 1,
        resetAt: new Date(Date.now() + 60_000),
        backend: "memory",
      }),
      getPreferencesFn: async () => ({
        optInConsent: true,
        stayTier: "BALANCED",
        transportMode: "TRAIN",
        pace: "RELAXED",
        interests: ["mountains"],
        version: 3,
        updatedAt: new Date().toISOString(),
      }),
    }
  );

  assert.equal(callCount, 2, "Expected single repair retry on malformed JSON");
  assert.equal(capturedHeaders["x-goog-api-key"], "free-tier-mock-key");
  assert.equal(capturedBody.includes("aarav.sharma@example.com"), false);
  assert.equal(capturedBody.includes(actor.userId), false);
  assert.equal(res.aiMeta.provider, "gemini");
  assert.equal(res.aiMeta.model, "gemini-3.5-flash-lite");
  assert.equal(res.aiMeta.fallbackUsed, false);
  assert.equal(res.aiMeta.consentApplied, true);
  assert.equal(res.recommendations.length, 1);
  assert.equal(res.recommendations[0]!.destination.slug, "munnar");
});

test("Exhausted quota or Gemini 429 fails safely into deterministic planner using grounded DB spots", async () => {
  const { GeminiPlannerProvider } = await import("../src/modules/planner/aiProvider.js");
  const { checkAndConsumeAiQuota, resetTestPlannerCache } =
    await import("../src/modules/planner/aiQuotaAndCache.js");
  const { generateTripPlan } = await import("../src/modules/planner/planner.service.js");
  resetTestPlannerCache();
  const { dataClient } = createSeededCatalogPlannerClient();
  const { store } = createMemoryCacheStore();

  let geminiCalls = 0;
  const failing429Provider = new GeminiPlannerProvider({
    apiKey: "free-tier-mock-key",
    fetchFn: async () => {
      geminiCalls += 1;
      return new Response(JSON.stringify({ error: { code: 429 } }), { status: 429 });
    },
  });

  const plan = await generateTripPlan(
    {
      input: {
        destinationSlug: "tawang",
        originCity: "Guwahati",
        startDate: "2026-11-10",
        endDate: "2026-11-13",
        travelersCount: 2,
      },
    },
    {
      dataClient,
      primaryProvider: failing429Provider,
      cacheStore: store,
      counterFn: async () => ({
        count: 1,
        resetAt: new Date(Date.now() + 60_000),
        backend: "memory",
      }),
    }
  );

  assert.equal(geminiCalls, 1);
  assert.equal(plan.persisted, false);
  assert.equal(plan.requiresUserApproval, true);
  assert.equal(plan.aiMeta.provider, "deterministic");
  assert.equal(plan.aiMeta.fallbackUsed, true);
  assert.equal(plan.aiMeta.degradedReason, "PROVIDER_QUOTA_EXHAUSTED");
  assert.equal(plan.days.length, 4);
  const groundedSpotStop = plan.days
    .flatMap((d) => d.stops)
    .find((s) => s.curatedSpotSlug !== null);
  assert.ok(groundedSpotStop, "Expected deterministic plan to ground to DB spots");
  assert.equal(typeof groundedSpotStop.lat, "number");

  // Now verify exhausted quota never even calls Gemini fetch
  const quotaStore = await checkAndConsumeAiQuota({
    actorKey: "user:test",
    counterFn: async (bucketKey) => ({
      count: bucketKey.includes("actor_rpm") ? 5 : 1,
      resetAt: new Date(Date.now() + 60_000),
      backend: "memory",
    }),
    limits: { actorRpm: 4, actorDaily: 25, globalRpm: 10, globalDaily: 400 },
  });
  assert.equal(quotaStore.allowed, false);
  assert.equal(quotaStore.reason, "ACTOR_RPM_EXCEEDED");

  let callsUnderExhaustedQuota = 0;
  const neverCalledGemini = new GeminiPlannerProvider({
    apiKey: "free-tier-mock-key",
    fetchFn: async () => {
      callsUnderExhaustedQuota += 1;
      return new Response("{}", { status: 200 });
    },
  });
  const { store: cache2 } = createMemoryCacheStore();
  const planUnderQuota = await generateTripPlan(
    {
      input: {
        destinationSlug: "tawang",
        originCity: "Guwahati",
        startDate: "2026-11-10",
        endDate: "2026-11-13",
        travelersCount: 2,
      },
    },
    {
      dataClient,
      primaryProvider: neverCalledGemini,
      cacheStore: cache2,
      counterFn: async () => ({
        count: 999,
        resetAt: new Date(Date.now() + 60_000),
        backend: "memory",
      }),
    }
  );
  assert.equal(callsUnderExhaustedQuota, 0);
  assert.equal(planUnderQuota.aiMeta.fallbackUsed, true);
  assert.equal(planUnderQuota.aiMeta.degradedReason, "ACTOR_RPM_EXCEEDED");
});

test("Cache keys isolate opted-in actors, demo visitors, preference versions, and unconsented users", async () => {
  const { DeterministicPlannerProvider, GeminiPlannerProvider } =
    await import("../src/modules/planner/aiProvider.js");
  const { buildPlannerCacheKey } =
    await import("../src/modules/planner/aiQuotaAndCache.js");
  const { generateTripPlan } = await import("../src/modules/planner/planner.service.js");
  const userA = makeAuth({ userId: "11111111-1111-4111-8111-111111111111" });
  const userB = makeAuth({ userId: "22222222-2222-4222-8222-222222222222" });
  const demoA = makeAuth({
    userId: "33333333-3333-4333-8333-333333333333",
    role: "DEMO_USER",
    isDemo: true,
  });
  const ctx = { operation: "generate_plan", destinationSlug: "munnar", nights: 3 };

  const keyUserAv1 = buildPlannerCacheKey({
    auth: userA,
    optInConsent: true,
    prefVersion: 1,
    operation: "generate_plan",
    normalizedContext: ctx,
  });
  const keyUserAv2 = buildPlannerCacheKey({
    auth: userA,
    optInConsent: true,
    prefVersion: 2,
    operation: "generate_plan",
    normalizedContext: ctx,
  });
  const keyUserB = buildPlannerCacheKey({
    auth: userB,
    optInConsent: true,
    prefVersion: 1,
    operation: "generate_plan",
    normalizedContext: ctx,
  });
  const keyDemoA = buildPlannerCacheKey({
    auth: demoA,
    optInConsent: true,
    prefVersion: 1,
    operation: "generate_plan",
    normalizedContext: ctx,
  });
  const keyNoConsent = buildPlannerCacheKey({
    auth: userA,
    optInConsent: false,
    prefVersion: 9,
    operation: "generate_plan",
    normalizedContext: ctx,
  });

  assert.equal(keyUserAv1.startsWith(`ai:v1:actor:user:${userA.userId}:v1:`), true);
  assert.notEqual(keyUserAv1, keyUserAv2);
  assert.notEqual(keyUserAv1, keyUserB);
  assert.equal(keyDemoA.startsWith(`ai:v1:actor:demo:${demoA.userId}:v1:`), true);
  assert.equal(keyNoConsent.startsWith("ai:v1:public:"), true);

  // Verify repeated service calls hit actor cache without invoking fallback provider twice
  const { dataClient } = createSeededCatalogPlannerClient();
  const { store, keys } = createMemoryCacheStore();
  let calls = 0;
  const fallbackSpy = new DeterministicPlannerProvider();
  const originalGen = fallbackSpy.generateDestinationPlan.bind(fallbackSpy);
  fallbackSpy.generateDestinationPlan = async (c) => {
    calls += 1;
    return originalGen(c);
  };

  const first = await generateTripPlan(
    {
      input: {
        destinationSlug: "munnar",
        originCity: "Bengaluru",
        startDate: "2026-12-10",
        endDate: "2026-12-13",
        travelersCount: 2,
      },
      auth: userA,
    },
    {
      dataClient,
      primaryProvider: new GeminiPlannerProvider({ apiKey: "" }),
      fallbackProvider: fallbackSpy,
      cacheStore: store,
      getPreferencesFn: async () => ({
        optInConsent: true,
        stayTier: "COMFORT",
        transportMode: "FLIGHT",
        pace: "RELAXED",
        interests: ["nature"],
        version: 4,
        updatedAt: new Date().toISOString(),
      }),
    }
  );
  const second = await generateTripPlan(
    {
      input: {
        destinationSlug: "munnar",
        originCity: "Bengaluru",
        startDate: "2026-12-10",
        endDate: "2026-12-13",
        travelersCount: 2,
      },
      auth: userA,
    },
    {
      dataClient,
      primaryProvider: new GeminiPlannerProvider({ apiKey: "" }),
      fallbackProvider: fallbackSpy,
      cacheStore: store,
      getPreferencesFn: async () => ({
        optInConsent: true,
        stayTier: "COMFORT",
        transportMode: "FLIGHT",
        pace: "RELAXED",
        interests: ["nature"],
        version: 4,
        updatedAt: new Date().toISOString(),
      }),
    }
  );

  assert.equal(calls, 1);
  assert.equal(first.aiMeta.cached, false);
  assert.equal(second.aiMeta.cached, true);
  assert.equal(second.aiMeta.cacheScope, "actor");
  assert.equal(keys[0]!.startsWith(`ai:v1:actor:user:${userA.userId}:v4:`), true);
});

test("Copilot emits approval-gated proposals, scrubs PII in chat instructions, and falls back deterministically", async () => {
  const { GeminiPlannerProvider } = await import("../src/modules/planner/aiProvider.js");
  const { generateTripPlan, suggestCopilotPatch } =
    await import("../src/modules/planner/planner.service.js");
  const { dataClient } = createSeededCatalogPlannerClient();
  const { store } = createMemoryCacheStore();

  const initialPlan = await generateTripPlan(
    {
      input: {
        destinationSlug: "munnar",
        originCity: "Bengaluru",
        startDate: "2026-12-10",
        endDate: "2026-12-13",
        travelersCount: 2,
      },
    },
    {
      dataClient,
      primaryProvider: new GeminiPlannerProvider({ apiKey: "" }),
      cacheStore: store,
    }
  );

  let sentBodyToGemini = "";
  const geminiCopilot = new GeminiPlannerProvider({
    apiKey: "free-tier-mock-key",
    fetchFn: async (_url, init) => {
      sentBodyToGemini = String(init?.body ?? "");
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      summary: "Relaxed Day 2 schedule around Munnar viewpoints.",
                      changeNotes: ["Day 2 trimmed to 2 relaxed tea-hill stops."],
                      days: initialPlan.days.map((d) => ({
                        dayNumber: d.dayNumber,
                        theme: d.theme,
                        stops: d.stops.slice(0, 2).map((s) => ({
                          timeSlot: s.timeSlot,
                          curatedSpotSlug: s.curatedSpotSlug,
                          title: s.title,
                          notes: s.notes,
                        })),
                      })),
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    },
  });

  const proposal = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "munnar",
        originCity: "Bengaluru",
        startDate: "2026-12-10",
        nights: 3,
        travelersCount: 2,
        instruction: "My phone is 9876543210, make Day 2 more relaxed",
        currentDays: initialPlan.days.map((d) => ({
          dayNumber: d.dayNumber,
          theme: d.theme,
          stops: d.stops.map((s) => ({
            timeSlot: s.timeSlot,
            curatedSpotSlug: s.curatedSpotSlug,
            title: s.title,
            notes: s.notes,
          })),
        })),
      },
    },
    {
      dataClient,
      primaryProvider: geminiCopilot,
      cacheStore: createMemoryCacheStore().store,
      counterFn: async () => ({
        count: 1,
        resetAt: new Date(Date.now() + 60_000),
        backend: "memory",
      }),
    }
  );

  assert.equal(proposal.applied, false);
  assert.equal(proposal.requiresUserApproval, true);
  assert.equal(sentBodyToGemini.includes("9876543210"), false);
  assert.equal(proposal.aiMeta.provider, "gemini");
  assert.equal(proposal.proposedDays[1]?.tripDate, "2026-12-11");

  // Deterministic fallback Copilot test
  const fallbackPatch = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "munnar",
        originCity: "Bengaluru",
        startDate: "2026-12-10",
        nights: 3,
        travelersCount: 2,
        instruction: "Swap a sightseeing stop on Day 2",
        currentDays: initialPlan.days.map((d) => ({
          dayNumber: d.dayNumber,
          theme: d.theme,
          stops: d.stops.map((s) => ({
            timeSlot: s.timeSlot,
            curatedSpotSlug: s.curatedSpotSlug,
            title: s.title,
            notes: s.notes,
          })),
        })),
      },
    },
    {
      dataClient,
      primaryProvider: new GeminiPlannerProvider({ apiKey: "" }),
      cacheStore: createMemoryCacheStore().store,
    }
  );
  assert.equal(fallbackPatch.applied, false);
  assert.equal(fallbackPatch.requiresUserApproval, true);
  assert.equal(fallbackPatch.aiMeta.provider, "deterministic");
  assert.equal(fallbackPatch.aiMeta.fallbackUsed, true);
  assert.ok(fallbackPatch.changeNotes.length >= 1);
});

test("HTTP /api/v1/planner/* enforces BFF signature and validates request payloads", async () => {
  const prevSecret = process.env.BFF_SHARED_SECRET;
  const prevDbUrl = process.env.DATABASE_URL;
  const prevNodeEnv = process.env.NODE_ENV;

  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = "";
  process.env.BFF_SHARED_SECRET = TEST_BFF_SECRET;
  const { env } = await import("../src/config/env.js");
  const { resetInMemoryStateForTests } = await import("../src/shared/stateStore.js");
  resetInMemoryStateForTests();
  const signingSecret = env.bffSharedSecret ?? TEST_BFF_SECRET;
  const { createApp } = await import("../src/app.js");
  const app = createApp();
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // Unsigned request rejected with 401
    const unsignedRes = await fetch(`${baseUrl}/api/v1/planner/status`);
    assert.equal(unsignedRes.status, 401);

    const signHeaders = (method: string, pathAndQuery: string, bodyText = "") => {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const nonce = crypto.randomUUID();
      const bodySha256 = sha256Hex(bodyText);
      const signature = computeBffSignature(signingSecret, {
        timestamp,
        nonce,
        method,
        path: pathAndQuery,
        bodySha256,
      });
      return {
        "Content-Type": "application/json",
        "X-BFF-Timestamp": timestamp,
        "X-BFF-Nonce": nonce,
        "X-BFF-Body-SHA256": bodySha256,
        "X-BFF-Signature": signature,
      };
    };

    const statusRes = await fetch(`${baseUrl}/api/v1/planner/status`, {
      headers: signHeaders("GET", "/api/v1/planner/status"),
    });
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as {
      freeTierOnly: boolean;
      fallbackProvider: string;
    };
    assert.equal(statusJson.freeTierOnly, true);
    assert.equal(statusJson.fallbackProvider, "deterministic");

    const invalidBody = JSON.stringify({ originCity: "Delhi", budgetPaise: 500 });
    const badBudgetRes = await fetch(`${baseUrl}/api/v1/planner/budget-match`, {
      method: "POST",
      headers: signHeaders("POST", "/api/v1/planner/budget-match", invalidBody),
      body: invalidBody,
    });
    assert.equal(badBudgetRes.status, 400);
    const badJson = (await badBudgetRes.json()) as { error: { code: string } };
    assert.equal(badJson.error.code, "VALIDATION_ERROR");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDbUrl;
    if (prevSecret === undefined) delete process.env.BFF_SHARED_SECRET;
    else process.env.BFF_SHARED_SECRET = prevSecret;
  }
});
