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

test("OpenAI-compatible providers (Groq/OpenRouter) chain cleanly, preserve grounding, and prevent hallucinated spots", async () => {
  const {
    ChainedAiPlannerProvider,
    createOpenRouterPlannerProvider,
    GeminiPlannerProvider,
  } = await import("../src/modules/planner/aiProvider.js");
  const { resetTestPlannerCache } =
    await import("../src/modules/planner/aiQuotaAndCache.js");
  const { generateTripPlan, getPlannerStatus, suggestCopilotPatch } =
    await import("../src/modules/planner/planner.service.js");
  resetTestPlannerCache();

  const { rows, dataClient } = createSeededCatalogPlannerClient();
  const munnar = rows.find((r) => r.slug === "munnar")!;
  const spotSlug = munnar.curatedSpots![0]!.slug;
  const spotName = munnar.curatedSpots![0]!.name;
  const secondSpotSlug = munnar.curatedSpots![1]?.slug ?? spotSlug;

  // Gemini 429 rate limits -> ChainedAiPlannerProvider seamlessly fails over to OpenRouter Free
  const failingGemini = new GeminiPlannerProvider({
    apiKey: "mock-gemini-key",
    fetchFn: async () => new Response("{}", { status: 429 }),
  });

  let capturedOpenRouterPrompt = "";
  const mockOpenRouter = createOpenRouterPlannerProvider({
    apiKey: "mock-openrouter-key",
    model: "openrouter/free",
    fetchFn: async (_url, init) => {
      capturedOpenRouterPrompt = String(init?.body ?? "");
      const bodyParsed = JSON.parse(capturedOpenRouterPrompt) as {
        messages: Array<{ content: string }>;
      };
      const userPrompt = bodyParsed.messages[1]?.content ?? "";
      const isCopilot = userPrompt.includes("copilot_suggest");

      const content = isCopilot
        ? JSON.stringify({
            summary: `Swapped Day 1 sightseeing in Munnar safely`,
            changeNotes: [`Replaced stop with curated ${secondSpotSlug}`],
            days: [
              {
                dayNumber: 1,
                theme: "Updated Tea Estates Day",
                stops: [
                  {
                    timeSlot: "Morning",
                    curatedSpotSlug: secondSpotSlug,
                    title: "Catalog Attraction",
                    notes: "Explore the curated hills cleanly after arrival.",
                  },
                  {
                    timeSlot: "Afternoon",
                    curatedSpotSlug: "hallucinated-nonexistent-spot",
                    title: "Local Tea Walk",
                    notes: "Enjoy scenery near your stay.",
                  },
                ],
              },
            ],
          })
        : JSON.stringify({
            recommendationReason:
              "Grounded Munnar getaway matching balanced stays, weather, and mountain transfers.",
            days: [
              {
                dayNumber: 1,
                theme: "Arrival & Tea Valley",
                stops: [
                  {
                    timeSlot: "Morning",
                    curatedSpotSlug: null,
                    title: "Arrive via Cochin gateway",
                    notes: "Road transfer toward Munnar tea estates.",
                  },
                  {
                    timeSlot: "Afternoon",
                    curatedSpotSlug: spotSlug,
                    title: spotName,
                    notes: "Explore verified Munnar attraction with relaxed pace.",
                  },
                ],
              },
            ],
          });

      return new Response(
        JSON.stringify({
          choices: [{ message: { content } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    },
  });

  const chain = new ChainedAiPlannerProvider([failingGemini, mockOpenRouter]);
  const status = getPlannerStatus({ primaryProvider: chain });
  assert.equal(status.liveAiAvailable, true);
  assert.deepEqual(status.configuredProviders, ["gemini", "openrouter"]);

  const { store } = createMemoryCacheStore();
  const plan = await generateTripPlan(
    {
      input: {
        destinationSlug: "munnar",
        originCity: "Bengaluru",
        startDate: "2026-12-18",
        endDate: "2026-12-20",
        travelersCount: 2,
      },
    },
    {
      dataClient,
      primaryProvider: chain,
      cacheStore: store,
      counterFn: async () => ({
        count: 1,
        resetAt: new Date(Date.now() + 60_000),
        backend: "memory",
      }),
      getWeatherFn: async ({ slug, name }) => ({
        status: "ok",
        destinationSlug: slug,
        destinationName: name,
        provider: "Open-Meteo",
        attribution: "Open-Meteo CC BY 4.0",
        attributionUrl: "https://open-meteo.com/",
        forecastWindowDays: 16,
        current: {
          tempC: 19,
          humidityPct: 72,
          windKmh: 8,
          weatherCode: 2,
          conditionLabel: "Partly cloudy",
          category: "partly_cloudy",
          observedAt: "2026-12-16T09:00",
        },
        daily: [
          {
            date: "2026-12-18",
            minTempC: 12,
            maxTempC: 21,
            rainProbPct: 15,
            weatherCode: 1,
            conditionLabel: "Partly cloudy",
            category: "partly_cloudy",
          },
        ],
        requestedRange: {
          startDate: "2026-12-18",
          endDate: "2026-12-20",
          datesWithinForecastWindow: 1,
          hasDatesOutsideForecastWindow: false,
          note: null,
        },
        cached: false,
      }),
    }
  );

  assert.equal(plan.aiMeta.provider, "openrouter");
  assert.equal(plan.aiMeta.model, "openrouter/free");
  assert.equal(plan.aiMeta.fallbackUsed, false);
  assert.ok(capturedOpenRouterPrompt.includes("groundedInventory"));
  assert.ok(capturedOpenRouterPrompt.includes("weatherContext"));
  assert.ok(capturedOpenRouterPrompt.includes("routingContext"));
  assert.ok(capturedOpenRouterPrompt.includes("12–21°C"));

  // Verify Copilot uses its own cache namespace (not generate_plan) and strips hallucinated slugs
  const copilotPatch = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "munnar",
        originCity: "Bengaluru",
        startDate: "2026-12-18",
        nights: 2,
        travelersCount: 2,
        instruction: "Swap afternoon stop with another tea estate sight",
        currentDays: plan.days.map((d) => ({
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
      primaryProvider: chain,
      cacheStore: store,
      counterFn: async () => ({
        count: 2,
        resetAt: new Date(Date.now() + 60_000),
        backend: "memory",
      }),
    }
  );

  assert.equal(copilotPatch.applied, false);
  assert.equal(copilotPatch.requiresUserApproval, true);
  assert.equal(copilotPatch.aiMeta.provider, "openrouter");
  assert.equal(copilotPatch.proposedDays[0]!.stops[0]!.curatedSpotSlug, secondSpotSlug);
  assert.equal(
    copilotPatch.proposedDays[0]!.stops[1]!.curatedSpotSlug,
    null,
    "Non-catalog spot slugs must be stripped safely"
  );
});

test("Deterministic planner/Copilot prevent duplicate attractions, fix Gangtok/hotel names, and handle exhausted spots honestly", async () => {
  const { DeterministicPlannerProvider } =
    await import("../src/modules/planner/aiProvider.js");
  const { resetTestPlannerCache } =
    await import("../src/modules/planner/aiQuotaAndCache.js");
  const { generateTripPlan, suggestCopilotPatch } =
    await import("../src/modules/planner/planner.service.js");
  resetTestPlannerCache();

  const { rows, dataClient } = createSeededCatalogPlannerClient();
  const gangtok = rows.find((r) => r.slug === "gangtok")!;
  const munnar = rows.find((r) => r.slug === "munnar")!;
  assert.equal(gangtok.nearestHubCity, "Siliguri (Bagdogra)");
  assert.ok(!gangtok.sandboxHotels.some((h) => h.name.includes("Deccan")));
  assert.ok(!munnar.sandboxHotels.some((h) => h.name.includes("Himalayan")));

  const offline = new DeterministicPlannerProvider();
  const longPlan = await generateTripPlan(
    {
      input: {
        destinationSlug: "gangtok",
        originCity: "Kolkata",
        startDate: "2027-01-10",
        endDate: "2027-01-17",
        travelersCount: 2,
      },
    },
    { dataClient, primaryProvider: offline, cacheStore: createMemoryCacheStore().store }
  );

  const scheduledSlugs = longPlan.days
    .flatMap((d) => d.stops)
    .map((s) => s.curatedSpotSlug)
    .filter((s): s is string => Boolean(s));
  assert.equal(
    new Set(scheduledSlugs).size,
    scheduledSlugs.length,
    "Same curated attraction must never repeat across multi-day plans"
  );

  // Copilot recommends an unused destination activity beyond catalog cleanly with unverified coords=null
  const recActivityPatch = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "gangtok",
        originCity: "Kolkata",
        startDate: "2027-01-10",
        nights: 7,
        travelersCount: 2,
        instruction: "Add another attraction stop on Day 2",
        currentDays: longPlan.days.map((d) => ({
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
    { dataClient, primaryProvider: offline, cacheStore: createMemoryCacheStore().store }
  );

  assert.equal(recActivityPatch.hasChanges, true);
  const addedUnverified = recActivityPatch.proposedDays[1]!.stops.find(
    (s) => s.isUnverified === true
  );
  assert.ok(
    addedUnverified,
    "Should add unverified destination activity without fabricated coords"
  );
  assert.equal(addedUnverified.lat, null);
  assert.equal(addedUnverified.lng, null);

  // When ALL curated spots AND destination activities are already scheduled, refuse duplicate addition
  const fullDays = longPlan.days.map((d, idx) =>
    idx === 2
      ? {
          ...d,
          stops: [
            ...d.stops,
            ...gangtok.activities.map((act) => ({
              timeSlot: "Evening" as const,
              curatedSpotSlug: null,
              title: act,
              notes: "Scheduled activity",
            })),
          ],
        }
      : d
  );
  const exhaustedPatch = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "gangtok",
        originCity: "Kolkata",
        startDate: "2027-01-10",
        nights: 7,
        travelersCount: 2,
        instruction: "Add another attraction stop on Day 2",
        currentDays: fullDays.map((d) => ({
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
    { dataClient, primaryProvider: offline, cacheStore: createMemoryCacheStore().store }
  );

  assert.equal(exhaustedPatch.hasChanges, false);
  assert.ok(exhaustedPatch.summary.toLowerCase().includes("already"));
  const afterSlugs = exhaustedPatch.proposedDays
    .flatMap((d) => d.stops)
    .map((s) => s.curatedSpotSlug)
    .filter((s): s is string => Boolean(s));
  assert.equal(new Set(afterSlugs).size, afterSlugs.length);

  // Explicit invalid day check
  const invalidDayPatch = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "gangtok",
        originCity: "Kolkata",
        startDate: "2027-01-10",
        nights: 7,
        travelersCount: 2,
        instruction: "Make Day 12 more relaxed",
        currentDays: longPlan.days.map((d) => ({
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
    { dataClient, primaryProvider: offline, cacheStore: createMemoryCacheStore().store }
  );
  assert.ok(invalidDayPatch.summary.includes("Day 12"));
  assert.ok(invalidDayPatch.summary.toLowerCase().includes("unchanged"));
  assert.equal(invalidDayPatch.hasChanges, false);

  // Named removal when ALL curated spots are already scheduled (Gangtok reproduction across any destination)
  const targetStopTitle = gangtok.curatedSpots![0]!.name;
  const removePatch = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "gangtok",
        originCity: "Kolkata",
        startDate: "2027-01-10",
        nights: 7,
        travelersCount: 2,
        instruction: `Remove ${targetStopTitle}`,
        currentDays: longPlan.days.map((d) => ({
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
    { dataClient, primaryProvider: offline, cacheStore: createMemoryCacheStore().store }
  );
  assert.equal(removePatch.hasChanges, true);
  assert.ok(removePatch.summary.includes("removed"));
  assert.equal(
    removePatch.proposedDays
      .flatMap((d) => d.stops)
      .some((s) => s.title === targetStopTitle),
    false
  );

  // Unverified destination-specific recommendation on another destination (Udaipur) never fabricates coordinates
  const udaipurPlan = await generateTripPlan(
    {
      input: {
        destinationSlug: "udaipur",
        originCity: "Jaipur",
        startDate: "2027-01-10",
        endDate: "2027-01-13",
        travelersCount: 2,
      },
    },
    { dataClient, primaryProvider: offline, cacheStore: createMemoryCacheStore().store }
  );

  const recommendPatch = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "udaipur",
        originCity: "Jaipur",
        startDate: "2027-01-10",
        nights: 3,
        travelersCount: 2,
        instruction: "Recommend a local activity on Day 2",
        currentDays: udaipurPlan.days.map((d) => ({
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
    { dataClient, primaryProvider: offline, cacheStore: createMemoryCacheStore().store }
  );
  assert.equal(recommendPatch.hasChanges, true);
});

test("Copilot attraction matching avoids generic-noun cross-matches and clarifies ambiguities across destinations", async () => {
  const { DeterministicPlannerProvider } =
    await import("../src/modules/planner/aiProvider.js");
  const { resetTestPlannerCache } =
    await import("../src/modules/planner/aiQuotaAndCache.js");
  const { generateTripPlan, suggestCopilotPatch } =
    await import("../src/modules/planner/planner.service.js");
  resetTestPlannerCache();

  const { dataClient } = createSeededCatalogPlannerClient();
  const offline = new DeterministicPlannerProvider();

  const gangtokPlan = await generateTripPlan(
    {
      input: {
        destinationSlug: "gangtok",
        originCity: "Kolkata",
        startDate: "2027-02-10",
        endDate: "2027-02-13",
        travelersCount: 2,
      },
    },
    { dataClient, primaryProvider: offline, cacheStore: createMemoryCacheStore().store }
  );

  const gangtokDaysWithTwoMonasteries = [
    {
      dayNumber: 1,
      theme: gangtokPlan.days[0]?.theme ?? "Day 1",
      stops: [
        {
          timeSlot: "Morning" as const,
          curatedSpotSlug: "rumtek-monastery",
          title: "Rumtek Monastery",
          notes: "Hilltop monastery visit.",
        },
        {
          timeSlot: "Afternoon" as const,
          curatedSpotSlug: "mg-marg",
          title: "MG Marg",
          notes: "Promenade walk.",
        },
      ],
    },
    {
      dayNumber: 2,
      theme: gangtokPlan.days[1]?.theme ?? "Day 2",
      stops: [
        {
          timeSlot: "Morning" as const,
          curatedSpotSlug: "enchey-monastery",
          title: "Enchey Monastery",
          notes: "Historic monastery overlooking Gangtok.",
        },
        {
          timeSlot: "Afternoon" as const,
          curatedSpotSlug: "ban-jhakri-falls",
          title: "Ban Jhakri Falls",
          notes: "Wooded waterfall park.",
        },
      ],
    },
    {
      dayNumber: 3,
      theme: gangtokPlan.days[2]?.theme ?? "Day 3",
      stops: [
        {
          timeSlot: "Morning" as const,
          curatedSpotSlug: "tashi-viewpoint",
          title: "Tashi Viewpoint",
          notes: "Mountain viewpoint.",
        },
      ],
    },
  ];

  // 1. Removing "Rumtek Monastery" must ONLY remove Rumtek Monastery and preserve Enchey Monastery and MG Marg
  const exactRemove = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "gangtok",
        originCity: "Kolkata",
        startDate: "2027-02-10",
        nights: 3,
        travelersCount: 2,
        instruction: "Remove Rumtek Monastery",
        currentDays: gangtokDaysWithTwoMonasteries,
      },
    },
    { dataClient, primaryProvider: offline, cacheStore: createMemoryCacheStore().store }
  );
  assert.equal(exactRemove.hasChanges, true);
  assert.equal(
    exactRemove.proposedDays.some((d) =>
      d.stops.some((s) => s.title === "Rumtek Monastery")
    ),
    false
  );
  assert.equal(
    exactRemove.proposedDays
      .find((d) => d.dayNumber === 2)
      ?.stops.some((s) => s.title === "Enchey Monastery"),
    true
  );
  assert.equal(
    exactRemove.proposedDays
      .find((d) => d.dayNumber === 1)
      ?.stops.some((s) => s.title === "MG Marg"),
    true
  );

  // 2. Ambiguous bare generic noun ("Remove monastery") must ask for clarification with zero changes
  const ambiguousRemove = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "gangtok",
        originCity: "Kolkata",
        startDate: "2027-02-10",
        nights: 3,
        travelersCount: 2,
        instruction: "Remove monastery",
        currentDays: gangtokDaysWithTwoMonasteries,
      },
    },
    { dataClient, primaryProvider: offline, cacheStore: createMemoryCacheStore().store }
  );
  assert.equal(ambiguousRemove.hasChanges, false);
  assert.match(ambiguousRemove.summary, /Rumtek Monastery/i);
  assert.match(ambiguousRemove.summary, /Enchey Monastery/i);
  assert.equal(
    ambiguousRemove.proposedDays.flatMap((d) => d.stops).length,
    gangtokDaysWithTwoMonasteries.flatMap((d) => d.stops).length
  );

  // 3. Synthetic pair across another destination (Udaipur lakes & palaces): "Replace Fateh Sagar Lake" preserves Lake Pichola, "Move temple" clarifies
  const udaipurSimilarDays = [
    {
      dayNumber: 1,
      theme: "Lakes & Old City",
      stops: [
        {
          timeSlot: "Morning" as const,
          curatedSpotSlug: "city-palace-udaipur",
          title: "City Palace Udaipur",
          notes: "Lakeside palace complex.",
        },
        {
          timeSlot: "Afternoon" as const,
          curatedSpotSlug: "lake-pichola",
          title: "Lake Pichola",
          notes: "Heritage lakefront.",
        },
      ],
    },
    {
      dayNumber: 2,
      theme: "Hills & Temples",
      stops: [
        {
          timeSlot: "Morning" as const,
          curatedSpotSlug: "fateh-sagar-lake",
          title: "Fateh Sagar Lake",
          notes: "Scenic lake promenade.",
        },
        {
          timeSlot: "Afternoon" as const,
          curatedSpotSlug: "jagdish-temple",
          title: "Jagdish Temple",
          notes: "Carved sandstone temple.",
        },
      ],
    },
    {
      dayNumber: 3,
      theme: "Outskirts",
      stops: [
        {
          timeSlot: "Morning" as const,
          curatedSpotSlug: "eklingji-temple",
          title: "Eklingji Temple",
          notes: "Ancient temple complex.",
        },
      ],
    },
  ];

  const replaceFatehSagar = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "udaipur",
        originCity: "Jaipur",
        startDate: "2027-03-05",
        nights: 3,
        travelersCount: 2,
        instruction: "Replace Fateh Sagar Lake on Day 2",
        currentDays: udaipurSimilarDays,
      },
    },
    { dataClient, primaryProvider: offline, cacheStore: createMemoryCacheStore().store }
  );
  assert.equal(replaceFatehSagar.hasChanges, true);
  assert.equal(
    replaceFatehSagar.proposedDays.find((d) => d.dayNumber === 1)?.stops.length,
    2
  );
  assert.equal(
    replaceFatehSagar.proposedDays
      .find((d) => d.dayNumber === 1)
      ?.stops.some((s) => s.title === "Lake Pichola"),
    true
  );
  assert.equal(
    replaceFatehSagar.proposedDays
      .find((d) => d.dayNumber === 2)
      ?.stops.some((s) => s.title === "Fateh Sagar Lake"),
    false
  );
  assert.equal(
    replaceFatehSagar.proposedDays
      .find((d) => d.dayNumber === 2)
      ?.stops.some((s) => s.title === "Jagdish Temple"),
    true
  );

  // Ambiguous generic move ("Move temple to Evening") with Jagdish Temple and Eklingji Temple
  const ambiguousTempleMove = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "udaipur",
        originCity: "Jaipur",
        startDate: "2027-03-05",
        nights: 3,
        travelersCount: 2,
        instruction: "Move temple to Evening",
        currentDays: udaipurSimilarDays,
      },
    },
    { dataClient, primaryProvider: offline, cacheStore: createMemoryCacheStore().store }
  );
  assert.equal(ambiguousTempleMove.hasChanges, false);
  assert.match(ambiguousTempleMove.summary, /Jagdish Temple/i);
  assert.match(ambiguousTempleMove.summary, /Eklingji Temple/i);

  // Move specific stop ("Move Jagdish Temple to Day 3") preserves unrelated Day 1 stops and avoids duplicates
  const moveTempleToDay3 = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "udaipur",
        originCity: "Jaipur",
        startDate: "2027-03-05",
        nights: 3,
        travelersCount: 2,
        instruction: "Move Jagdish Temple to Day 3",
        currentDays: udaipurSimilarDays,
      },
    },
    { dataClient, primaryProvider: offline, cacheStore: createMemoryCacheStore().store }
  );
  assert.equal(moveTempleToDay3.hasChanges, true);
  assert.equal(
    moveTempleToDay3.proposedDays
      .find((d) => d.dayNumber === 2)
      ?.stops.some((s) => s.title === "Jagdish Temple"),
    false
  );
  assert.equal(
    moveTempleToDay3.proposedDays
      .find((d) => d.dayNumber === 3)
      ?.stops.some((s) => s.title === "Jagdish Temple"),
    true
  );
  assert.deepEqual(
    moveTempleToDay3.proposedDays
      .find((d) => d.dayNumber === 1)
      ?.stops.map((s) => ({ timeSlot: s.timeSlot, title: s.title })),
    udaipurSimilarDays[0]?.stops.map((s) => ({ timeSlot: s.timeSlot, title: s.title }))
  );

  // Rearrange Day 1 preserves Day 2 and Day 3 verbatim
  const rearrangeDay1 = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "udaipur",
        originCity: "Jaipur",
        startDate: "2027-03-05",
        nights: 3,
        travelersCount: 2,
        instruction: "Rearrange Day 1",
        currentDays: udaipurSimilarDays,
      },
    },
    { dataClient, primaryProvider: offline, cacheStore: createMemoryCacheStore().store }
  );
  assert.equal(rearrangeDay1.hasChanges, true);
  assert.deepEqual(
    rearrangeDay1.proposedDays[1]?.stops.map((s) => ({
      timeSlot: s.timeSlot,
      title: s.title,
    })),
    udaipurSimilarDays[1]?.stops.map((s) => ({ timeSlot: s.timeSlot, title: s.title }))
  );
  assert.deepEqual(
    rearrangeDay1.proposedDays[2]?.stops.map((s) => ({
      timeSlot: s.timeSlot,
      title: s.title,
    })),
    udaipurSimilarDays[2]?.stops.map((s) => ({ timeSlot: s.timeSlot, title: s.title }))
  );

  // 4. Live AI provider guard: if an AI model illegally mutates Day 1 when user asked only about Day 2, post-validator restores Day 1 verbatim
  const scopedGuardProvider = Object.assign(Object.create(offline), {
    name: "gemini" as const,
    model: "gemini-mock",
    isConfigured: () => true,
    async suggestPlanRefinement() {
      return {
        summary: "Updated Day 2 and accidentally altered Day 1.",
        changeNotes: ["Removed Fateh Sagar Lake on Day 2."],
        days: [
          {
            dayNumber: 1,
            theme: "Unauthorized Day 1 Edit",
            stops: [
              {
                timeSlot: "Morning" as const,
                curatedSpotSlug: "city-palace-udaipur",
                title: "City Palace Udaipur",
                notes: "Unauthorized removal of Lake Pichola.",
              },
            ],
          },
          {
            dayNumber: 2,
            theme: udaipurSimilarDays[1]!.theme,
            stops: [udaipurSimilarDays[1]!.stops[1]!],
          },
          udaipurSimilarDays[2]!,
        ],
      };
    },
  });

  const guardedLivePatch = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "udaipur",
        originCity: "Jaipur",
        startDate: "2027-03-05",
        nights: 3,
        travelersCount: 2,
        instruction: "Remove Fateh Sagar Lake on Day 2",
        currentDays: udaipurSimilarDays,
      },
    },
    {
      dataClient,
      primaryProvider: scopedGuardProvider,
      cacheStore: createMemoryCacheStore().store,
    }
  );
  assert.equal(guardedLivePatch.hasChanges, true);
  assert.deepEqual(
    guardedLivePatch.proposedDays[0]?.stops.map((s) => ({
      timeSlot: s.timeSlot,
      title: s.title,
    })),
    udaipurSimilarDays[0]?.stops.map((s) => ({ timeSlot: s.timeSlot, title: s.title }))
  );
  assert.equal(
    guardedLivePatch.proposedDays[1]?.stops.some((s) => s.title === "Fateh Sagar Lake"),
    false
  );
  assert.equal(
    guardedLivePatch.proposedDays[1]?.stops.some((s) => s.title === "Jagdish Temple"),
    true
  );

  // Live AI provider guard: ambiguous bare generic noun ("Remove temple") rejects unauthorized mutation before user approval
  const ambiguousLiveGuardPatch = await suggestCopilotPatch(
    {
      input: {
        destinationSlug: "udaipur",
        originCity: "Jaipur",
        startDate: "2027-03-05",
        nights: 3,
        travelersCount: 2,
        instruction: "Remove temple",
        currentDays: udaipurSimilarDays,
      },
    },
    {
      dataClient,
      primaryProvider: scopedGuardProvider,
      cacheStore: createMemoryCacheStore().store,
    }
  );
  assert.equal(ambiguousLiveGuardPatch.hasChanges, false);
  assert.match(ambiguousLiveGuardPatch.summary, /Jagdish Temple/i);
  assert.match(ambiguousLiveGuardPatch.summary, /Eklingji Temple/i);
});
