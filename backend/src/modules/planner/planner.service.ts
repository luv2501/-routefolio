import { env } from "../../config/env.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { AppError } from "../../middlewares/errorHandler.js";
import type { AuthContext } from "../../middlewares/auth.js";
import { logger } from "../../shared/logger.js";
import { getPrisma } from "../../shared/prisma.js";
import type { BestMonthCode } from "../destinations/destinations.schema.js";
import type {
  DestinationCuratedSpotDto,
  DestinationListItemDto,
} from "../destinations/destinations.service.js";
import {
  getActorPreferences,
  type PreferencesResponse,
} from "../preferences/preferences.service.js";
import {
  buildWhitelistedBudgetMatchContext,
  buildWhitelistedCopilotContext,
  buildWhitelistedGeneratePlanContext,
  type WhitelistedPlannerPreferences,
} from "./aiPrivacy.js";
import {
  AiProviderError,
  DeterministicPlannerProvider,
  GeminiPlannerProvider,
  type PlannerAiProvider,
} from "./aiProvider.js";
import {
  buildPlannerCacheKey,
  checkAndConsumeAiQuota,
  createDefaultPlannerCacheStore,
  resolveQuotaActorKey,
  type PlannerCacheStore,
  type RateCounterFn,
} from "./aiQuotaAndCache.js";
import {
  computeStayAndTravelEstimate,
  type BudgetEstimateBreakdown,
  type PlannerHotelCandidate,
  type PlannerTransportCandidate,
} from "./planner.estimator.js";
import {
  computeDateDiffNights,
  type AiBudgetRecommendationOutput,
  type AiCopilotPatchOutput,
  type AiDestinationPlanOutput,
  type BudgetMatchRequestInput,
  type CopilotRequestInput,
  type GeneratePlanRequestInput,
} from "./planner.schema.js";

const MONTHS: readonly BestMonthCode[] = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const DEFAULT_NEUTRAL_PREFERENCES: WhitelistedPlannerPreferences = {
  stayTier: "BALANCED",
  transportMode: "ANY",
  pace: "BALANCED",
  interests: [],
};

export interface DestinationWithInventoryRow extends DestinationListItemDto {
  curatedSpots?: DestinationCuratedSpotDto[];
  sandboxHotels: PlannerHotelCandidate[];
  sandboxTransports: PlannerTransportCandidate[];
}

export interface PlannerDataClient {
  destination: {
    findMany(args: Prisma.DestinationFindManyArgs): Promise<unknown[]>;
    findFirst(args: Prisma.DestinationFindFirstArgs): Promise<unknown | null>;
  };
}

export interface PlannerServiceDependencies {
  dataClient?: PlannerDataClient;
  primaryProvider?: PlannerAiProvider;
  fallbackProvider?: PlannerAiProvider;
  cacheStore?: PlannerCacheStore;
  counterFn?: RateCounterFn;
  getPreferencesFn?: (auth: AuthContext) => Promise<PreferencesResponse>;
}

export interface PlannerAiMeta {
  provider: "gemini" | "deterministic";
  model: string;
  cached: boolean;
  cacheScope: "actor" | "public";
  fallbackUsed: boolean;
  degradedReason: string | null;
  consentApplied: boolean;
  quotaRemaining: {
    actorDaily: number;
    globalDaily: number;
  } | null;
}

export interface BudgetMatchRecommendationDto {
  destination: DestinationListItemDto;
  estimate: BudgetEstimateBreakdown;
  withinBudget: boolean;
  budgetDeltaPaise: number;
  whyRecommended: string;
  highlights: string[];
}

export interface BudgetMatchResponseDto {
  originCity: string;
  budgetPaise: number;
  nights: number;
  travelersCount: number;
  withinBudgetCount: number;
  recommendations: BudgetMatchRecommendationDto[];
  aiMeta: PlannerAiMeta;
}

export interface PlannedDayStopDto {
  sortOrder: number;
  timeSlot: "Morning" | "Afternoon" | "Evening";
  curatedSpotSlug: string | null;
  title: string;
  notes: string;
  lat: number | null;
  lng: number | null;
  isAiGenerated: boolean;
}

export interface PlannedDayDto {
  dayNumber: number;
  tripDate: string;
  theme: string;
  stops: PlannedDayStopDto[];
}

export interface GeneratePlanResponseDto {
  persisted: false;
  requiresUserApproval: true;
  destination: DestinationListItemDto;
  originCity: string;
  startDate: string;
  endDate: string;
  nights: number;
  travelersCount: number;
  planningMode: "DESTINATION_FIRST";
  budgetBreakdown: BudgetEstimateBreakdown;
  recommendationReason: string;
  days: PlannedDayDto[];
  aiMeta: PlannerAiMeta;
}

export interface CopilotPatchResponseDto {
  applied: false;
  requiresUserApproval: true;
  destinationSlug: string;
  summary: string;
  changeNotes: string[];
  proposedDays: PlannedDayDto[];
  aiMeta: PlannerAiMeta;
}

const PLANNER_DESTINATION_SELECT = {
  id: true,
  slug: true,
  name: true,
  state: true,
  region: true,
  category: true,
  secondaryCategories: true,
  summary: true,
  bestMonths: true,
  idealNightsMin: true,
  idealNightsMax: true,
  nearestHubCity: true,
  budgetLowPaise: true,
  budgetMidPaise: true,
  budgetComfortPaise: true,
  budgetNotes: true,
  activities: true,
  lat: true,
  lng: true,
  imageUrl: true,
  imageSourcePage: true,
  imageAttribution: true,
  imageLicense: true,
  imageLicenseUrl: true,
  isFeatured: true,
} satisfies Prisma.DestinationSelect;

function resolvePlannerMonth(isoDate: string): BestMonthCode {
  const monthIdx = Number(isoDate.slice(5, 7)) - 1;
  return MONTHS[monthIdx] ?? "Oct";
}

function addUtcDaysIso(startDateIso: string, addDays: number): string {
  const base = new Date(`${startDateIso}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + addDays);
  return base.toISOString().slice(0, 10);
}

async function resolveEffectivePreferences(params: {
  auth?: AuthContext;
  requestStayTier?: WhitelistedPlannerPreferences["stayTier"];
  requestTransportMode?: WhitelistedPlannerPreferences["transportMode"];
  requestPace?: WhitelistedPlannerPreferences["pace"];
  getPreferencesFn?: (auth: AuthContext) => Promise<PreferencesResponse>;
}): Promise<{
  effectivePrefs: WhitelistedPlannerPreferences;
  optInConsent: boolean;
  prefVersion: number;
}> {
  let stored: PreferencesResponse | null = null;
  if (params.auth) {
    const loader = params.getPreferencesFn ?? getActorPreferences;
    stored = await loader(params.auth);
  }

  const optInConsent = Boolean(stored?.optInConsent);
  const base = optInConsent && stored ? stored : DEFAULT_NEUTRAL_PREFERENCES;

  return {
    effectivePrefs: {
      stayTier: params.requestStayTier ?? base.stayTier,
      transportMode: params.requestTransportMode ?? base.transportMode,
      pace: params.requestPace ?? base.pace,
      interests: optInConsent && stored ? stored.interests : [],
    },
    optInConsent,
    prefVersion: stored?.version ?? 1,
  };
}

function toPublicDestinationItem(
  row: DestinationWithInventoryRow
): DestinationListItemDto {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    state: row.state,
    region: row.region,
    category: row.category,
    secondaryCategories: row.secondaryCategories,
    summary: row.summary,
    bestMonths: row.bestMonths,
    idealNightsMin: row.idealNightsMin,
    idealNightsMax: row.idealNightsMax,
    nearestHubCity: row.nearestHubCity,
    budgetLowPaise: row.budgetLowPaise,
    budgetMidPaise: row.budgetMidPaise,
    budgetComfortPaise: row.budgetComfortPaise,
    budgetNotes: row.budgetNotes,
    activities: row.activities,
    lat: row.lat,
    lng: row.lng,
    imageUrl: row.imageUrl,
    imageSourcePage: row.imageSourcePage,
    imageAttribution: row.imageAttribution,
    imageLicense: row.imageLicense,
    imageLicenseUrl: row.imageLicenseUrl,
    isFeatured: row.isFeatured,
  };
}

async function executeWithQuotaAndFallback<TResult>(params: {
  actorKey: string;
  cacheKey: string;
  cacheScope: "actor" | "public";
  consentApplied: boolean;
  primary: PlannerAiProvider;
  fallback: PlannerAiProvider;
  cacheStore: PlannerCacheStore;
  counterFn?: RateCounterFn;
  runProvider: (provider: PlannerAiProvider) => Promise<TResult>;
}): Promise<{ result: TResult; aiMeta: PlannerAiMeta }> {
  const cached = await params.cacheStore.get(params.cacheKey);
  if (cached && typeof cached === "object") {
    const entry = cached as {
      result?: TResult;
      provider?: "gemini" | "deterministic";
      model?: string;
    };
    if (entry.result) {
      return {
        result: entry.result,
        aiMeta: {
          provider: entry.provider ?? params.fallback.name,
          model: entry.model ?? params.fallback.model,
          cached: true,
          cacheScope: params.cacheScope,
          fallbackUsed: (entry.provider ?? params.fallback.name) !== params.primary.name,
          degradedReason: null,
          consentApplied: params.consentApplied,
          quotaRemaining: null,
        },
      };
    }
  }

  let quotaDecision: Awaited<ReturnType<typeof checkAndConsumeAiQuota>> | null = null;
  let degradedReason: string;

  if (params.primary.isConfigured()) {
    quotaDecision = await checkAndConsumeAiQuota({
      actorKey: params.actorKey,
      counterFn: params.counterFn,
    });

    if (quotaDecision.allowed) {
      try {
        const result = await params.runProvider(params.primary);
        await params.cacheStore.set(
          params.cacheKey,
          {
            provider: params.primary.name,
            model: params.primary.model,
            result,
          },
          env.aiCacheTtlSeconds
        );
        return {
          result,
          aiMeta: {
            provider: params.primary.name,
            model: params.primary.model,
            cached: false,
            cacheScope: params.cacheScope,
            fallbackUsed: false,
            degradedReason: null,
            consentApplied: params.consentApplied,
            quotaRemaining: {
              actorDaily: quotaDecision.actorDailyRemaining,
              globalDaily: quotaDecision.globalDailyRemaining,
            },
          },
        };
      } catch (error) {
        degradedReason =
          error instanceof AiProviderError ? error.code : "PROVIDER_UNAVAILABLE";
        logger.warn("Primary AI provider failed; degrading to deterministic planner", {
          degradedReason,
          errorMessage: error instanceof Error ? error.message : String(error),
        });
      }
    } else {
      degradedReason = quotaDecision.reason ?? "QUOTA_EXHAUSTED";
    }
  } else {
    degradedReason = "PROVIDER_NOT_CONFIGURED";
  }

  const fallbackResult = await params.runProvider(params.fallback);
  await params.cacheStore.set(
    params.cacheKey,
    {
      provider: params.fallback.name,
      model: params.fallback.model,
      result: fallbackResult,
    },
    env.aiCacheTtlSeconds
  );

  return {
    result: fallbackResult,
    aiMeta: {
      provider: params.fallback.name,
      model: params.fallback.model,
      cached: false,
      cacheScope: params.cacheScope,
      fallbackUsed: true,
      degradedReason,
      consentApplied: params.consentApplied,
      quotaRemaining: quotaDecision
        ? {
            actorDaily: quotaDecision.actorDailyRemaining,
            globalDaily: quotaDecision.globalDailyRemaining,
          }
        : null,
    },
  };
}

export function getPlannerStatus(deps?: { primaryProvider?: PlannerAiProvider }): {
  activePrimaryProvider: string;
  fallbackProvider: string;
  geminiConfigured: boolean;
  geminiModel: string;
  freeTierOnly: true;
  quotas: {
    actorRpm: number;
    actorDaily: number;
    globalRpm: number;
    globalDaily: number;
  };
} {
  const primary = deps?.primaryProvider ?? new GeminiPlannerProvider();
  const configured = primary.isConfigured();
  return {
    activePrimaryProvider: configured ? primary.name : "deterministic",
    fallbackProvider: "deterministic",
    geminiConfigured: configured,
    geminiModel: primary.model,
    freeTierOnly: true,
    quotas: {
      actorRpm: env.aiActorRpmQuota,
      actorDaily: env.aiActorDailyQuota,
      globalRpm: env.aiGlobalRpmQuota,
      globalDaily: env.aiGlobalDailyQuota,
    },
  };
}

/**
 * Budget-First planner: computes exact Stay + Intercity Transit estimates across
 * the 100 PostgreSQL destinations + sandbox inventory, passes compact non-PII candidates
 * through quota/cache + Gemini (or deterministic fallback), and validates slugs.
 */
export async function matchDestinationsByBudget(
  params: {
    input: BudgetMatchRequestInput;
    auth?: AuthContext;
    guestToken?: string;
    clientIp?: string;
  },
  deps: PlannerServiceDependencies = {}
): Promise<BudgetMatchResponseDto> {
  const dataClient = deps.dataClient ?? (getPrisma() as unknown as PlannerDataClient);
  const primary = deps.primaryProvider ?? new GeminiPlannerProvider();
  const fallback = deps.fallbackProvider ?? new DeterministicPlannerProvider();
  const cacheStore = deps.cacheStore ?? createDefaultPlannerCacheStore();

  const { effectivePrefs, optInConsent, prefVersion } = await resolveEffectivePreferences(
    {
      auth: params.auth,
      requestStayTier: params.input.stayTier,
      requestTransportMode: params.input.transportMode,
      getPreferencesFn: deps.getPreferencesFn,
    }
  );

  const whereConditions: Prisma.DestinationWhereInput[] = [{ isActive: true }];
  if (params.input.category) {
    whereConditions.push({
      OR: [
        { category: params.input.category },
        { secondaryCategories: { has: params.input.category } },
      ],
    });
  }
  if (params.input.region) {
    whereConditions.push({ region: params.input.region });
  }

  const rows = (await dataClient.destination.findMany({
    where: whereConditions.length === 1 ? whereConditions[0] : { AND: whereConditions },
    orderBy: [{ isFeatured: "desc" }, { budgetLowPaise: "asc" }],
    select: {
      ...PLANNER_DESTINATION_SELECT,
      sandboxHotels: {
        where: { isActive: true },
        select: {
          id: true,
          code: true,
          name: true,
          tier: true,
          locality: true,
          pricePerNightPaise: true,
          amenities: true,
          isSandbox: true,
        },
      },
      sandboxTransports: {
        where: { isActive: true },
        select: {
          id: true,
          code: true,
          originCity: true,
          mode: true,
          carrierName: true,
          departureTime: true,
          durationMins: true,
          pricePerPersonPaise: true,
          isSandbox: true,
        },
      },
    },
  })) as DestinationWithInventoryRow[];

  if (rows.length === 0) {
    throw new AppError(
      404,
      "NO_MATCHING_DESTINATIONS",
      "No active destinations matched those category or region filters."
    );
  }

  const evaluated = rows.map((row) => {
    const estimate = computeStayAndTravelEstimate({
      destination: row,
      hotels: row.sandboxHotels,
      transports: row.sandboxTransports,
      originCity: params.input.originCity,
      nights: params.input.nights,
      travelersCount: params.input.travelersCount,
      stayTier: effectivePrefs.stayTier,
      transportMode: effectivePrefs.transportMode,
    });
    const budgetDeltaPaise = params.input.budgetPaise - estimate.estStayTravelPaise;
    const withinBudget = budgetDeltaPaise >= 0;
    const seasonMatch = params.input.month
      ? row.bestMonths.includes(params.input.month)
      : false;

    const preScore =
      (withinBudget
        ? 100
        : -Math.min(90, Math.round(Math.abs(budgetDeltaPaise) / 10000))) +
      (seasonMatch ? 20 : 0) +
      (row.isFeatured ? 5 : 0);

    return { row, estimate, budgetDeltaPaise, withinBudget, preScore };
  });

  const withinBudgetCount = evaluated.filter((item) => item.withinBudget).length;
  const topCandidates = [...evaluated]
    .sort((a, b) => b.preScore - a.preScore)
    .slice(0, 12);

  const bySlug = new Map(topCandidates.map((item) => [item.row.slug, item]));

  const promptContext = buildWhitelistedBudgetMatchContext({
    originCity: params.input.originCity,
    budgetPaise: params.input.budgetPaise,
    nights: params.input.nights,
    travelersCount: params.input.travelersCount,
    month: params.input.month ?? null,
    category: params.input.category ?? null,
    region: params.input.region ?? null,
    effectivePrefs,
    candidates: topCandidates.map((item) => ({
      slug: item.row.slug,
      name: item.row.name,
      state: item.row.state,
      region: item.row.region,
      category: item.row.category,
      bestMonths: item.row.bestMonths,
      idealNightsMin: item.row.idealNightsMin,
      idealNightsMax: item.row.idealNightsMax,
      estStayTravelPaise: item.estimate.estStayTravelPaise,
      withinBudget: item.withinBudget,
      activities: item.row.activities,
      summary: item.row.summary,
    })),
  });

  const actorKey = resolveQuotaActorKey({
    auth: params.auth,
    guestToken: params.guestToken,
    clientIp: params.clientIp,
  });

  const cacheScope: "actor" | "public" = params.auth && optInConsent ? "actor" : "public";
  const cacheKey = buildPlannerCacheKey({
    auth: params.auth,
    optInConsent,
    prefVersion,
    operation: "budget_match",
    normalizedContext: promptContext,
  });

  const { result: aiOutput, aiMeta } =
    await executeWithQuotaAndFallback<AiBudgetRecommendationOutput>({
      actorKey,
      cacheKey,
      cacheScope,
      consentApplied: optInConsent,
      primary,
      fallback,
      cacheStore,
      counterFn: deps.counterFn,
      runProvider: (provider) => provider.recommendBudgetDestinations(promptContext),
    });

  const recommendations: BudgetMatchRecommendationDto[] = [];
  const seen = new Set<string>();

  for (const rec of aiOutput.recommendations) {
    const matched = bySlug.get(rec.slug);
    if (!matched || seen.has(rec.slug)) continue;
    seen.add(rec.slug);
    recommendations.push({
      destination: toPublicDestinationItem(matched.row),
      estimate: matched.estimate,
      withinBudget: matched.withinBudget,
      budgetDeltaPaise: matched.budgetDeltaPaise,
      whyRecommended: rec.whyRecommended,
      highlights: rec.highlights,
    });
    if (recommendations.length >= params.input.maxResults) break;
  }

  return {
    originCity: params.input.originCity,
    budgetPaise: params.input.budgetPaise,
    nights: params.input.nights,
    travelersCount: params.input.travelersCount,
    withinBudgetCount,
    recommendations,
    aiMeta,
  };
}

/**
 * Destination-First planner: builds an editable, non-persisted multi-day trip proposal
 * anchored to PostgreSQL curated spots + integer-paise sandbox stay/transport estimates.
 */
export async function generateTripPlan(
  params: {
    input: GeneratePlanRequestInput;
    auth?: AuthContext;
    guestToken?: string;
    clientIp?: string;
  },
  deps: PlannerServiceDependencies = {}
): Promise<GeneratePlanResponseDto> {
  const dataClient = deps.dataClient ?? (getPrisma() as unknown as PlannerDataClient);
  const primary = deps.primaryProvider ?? new GeminiPlannerProvider();
  const fallback = deps.fallbackProvider ?? new DeterministicPlannerProvider();
  const cacheStore = deps.cacheStore ?? createDefaultPlannerCacheStore();

  const row = (await dataClient.destination.findFirst({
    where: {
      slug: params.input.destinationSlug,
      isActive: true,
    },
    select: {
      ...PLANNER_DESTINATION_SELECT,
      curatedSpots: {
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          slug: true,
          name: true,
          category: true,
          description: true,
          defaultDurationMins: true,
          lat: true,
          lng: true,
          sourceUrl: true,
        },
      },
      sandboxHotels: {
        where: { isActive: true },
        select: {
          id: true,
          code: true,
          name: true,
          tier: true,
          locality: true,
          pricePerNightPaise: true,
          amenities: true,
          isSandbox: true,
        },
      },
      sandboxTransports: {
        where: { isActive: true },
        select: {
          id: true,
          code: true,
          originCity: true,
          mode: true,
          carrierName: true,
          departureTime: true,
          durationMins: true,
          pricePerPersonPaise: true,
          isSandbox: true,
        },
      },
    },
  })) as DestinationWithInventoryRow | null;

  if (!row) {
    throw new AppError(
      404,
      "DESTINATION_NOT_FOUND",
      `Destination '${params.input.destinationSlug}' could not be found.`
    );
  }

  const nights = computeDateDiffNights(params.input.startDate, params.input.endDate);
  const { effectivePrefs, optInConsent, prefVersion } = await resolveEffectivePreferences(
    {
      auth: params.auth,
      requestStayTier: params.input.stayTier,
      requestTransportMode: params.input.transportMode,
      requestPace: params.input.pace,
      getPreferencesFn: deps.getPreferencesFn,
    }
  );

  const budgetBreakdown = computeStayAndTravelEstimate({
    destination: row,
    hotels: row.sandboxHotels,
    transports: row.sandboxTransports,
    originCity: params.input.originCity,
    nights,
    travelersCount: params.input.travelersCount,
    stayTier: effectivePrefs.stayTier,
    transportMode: effectivePrefs.transportMode,
  });

  const curatedSpots = row.curatedSpots ?? [];
  const spotBySlug = new Map(curatedSpots.map((spot) => [spot.slug, spot]));
  const travelMonth = resolvePlannerMonth(params.input.startDate);

  const promptContext = buildWhitelistedGeneratePlanContext({
    originCity: params.input.originCity,
    destinationSlug: row.slug,
    destinationName: row.name,
    state: row.state,
    nights,
    travelersCount: params.input.travelersCount,
    travelMonth,
    budgetPaise: params.input.budgetPaise ?? null,
    estStayTravelPaise: budgetBreakdown.estStayTravelPaise,
    effectivePrefs,
    curatedSpots,
  });

  const actorKey = resolveQuotaActorKey({
    auth: params.auth,
    guestToken: params.guestToken,
    clientIp: params.clientIp,
  });

  const cacheScope: "actor" | "public" = params.auth && optInConsent ? "actor" : "public";
  const cacheKey = buildPlannerCacheKey({
    auth: params.auth,
    optInConsent,
    prefVersion,
    operation: "generate_plan",
    normalizedContext: promptContext,
  });

  const { result: aiPlan, aiMeta } =
    await executeWithQuotaAndFallback<AiDestinationPlanOutput>({
      actorKey,
      cacheKey,
      cacheScope,
      consentApplied: optInConsent,
      primary,
      fallback,
      cacheStore,
      counterFn: deps.counterFn,
      runProvider: (provider) => provider.generateDestinationPlan(promptContext),
    });

  const usedAi = aiMeta.provider !== "deterministic";
  const days: PlannedDayDto[] = aiPlan.days
    .sort((a, b) => a.dayNumber - b.dayNumber)
    .slice(0, nights + 1)
    .map((day, idx) => {
      const dayNumber = idx + 1;
      return {
        dayNumber,
        tripDate: addUtcDaysIso(params.input.startDate, idx),
        theme: day.theme,
        stops: day.stops.map((stop, stopIdx) => {
          const spot = stop.curatedSpotSlug
            ? spotBySlug.get(stop.curatedSpotSlug)
            : undefined;
          return {
            sortOrder: stopIdx + 1,
            timeSlot: stop.timeSlot,
            curatedSpotSlug: spot ? spot.slug : null,
            title: spot ? spot.name : stop.title,
            notes: stop.notes,
            lat: spot ? spot.lat : row.lat,
            lng: spot ? spot.lng : row.lng,
            isAiGenerated: usedAi,
          };
        }),
      };
    });

  return {
    persisted: false,
    requiresUserApproval: true,
    destination: toPublicDestinationItem(row),
    originCity: params.input.originCity,
    startDate: params.input.startDate,
    endDate: params.input.endDate,
    nights,
    travelersCount: params.input.travelersCount,
    planningMode: "DESTINATION_FIRST",
    budgetBreakdown,
    recommendationReason: aiPlan.recommendationReason,
    days,
    aiMeta,
  };
}

/**
 * Interactive Copilot refinement proposal: takes user's natural-language request
 * plus current itinerary state, returns a grounded diff proposal (`applied: false`,
 * `requiresUserApproval: true`) without mutating saved state.
 */
export async function suggestCopilotPatch(
  params: {
    input: CopilotRequestInput;
    startDate?: string;
    auth?: AuthContext;
    guestToken?: string;
    clientIp?: string;
  },
  deps: PlannerServiceDependencies = {}
): Promise<CopilotPatchResponseDto> {
  const dataClient = deps.dataClient ?? (getPrisma() as unknown as PlannerDataClient);
  const primary = deps.primaryProvider ?? new GeminiPlannerProvider();
  const fallback = deps.fallbackProvider ?? new DeterministicPlannerProvider();
  const cacheStore = deps.cacheStore ?? createDefaultPlannerCacheStore();

  const row = (await dataClient.destination.findFirst({
    where: {
      slug: params.input.destinationSlug,
      isActive: true,
    },
    select: {
      ...PLANNER_DESTINATION_SELECT,
      curatedSpots: {
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          slug: true,
          name: true,
          category: true,
          description: true,
          defaultDurationMins: true,
          lat: true,
          lng: true,
          sourceUrl: true,
        },
      },
      sandboxHotels: { where: { isActive: true }, take: 1, select: { id: true } },
      sandboxTransports: { where: { isActive: true }, take: 1, select: { id: true } },
    },
  })) as DestinationWithInventoryRow | null;

  if (!row) {
    throw new AppError(
      404,
      "DESTINATION_NOT_FOUND",
      `Destination '${params.input.destinationSlug}' could not be found.`
    );
  }

  const { effectivePrefs, optInConsent, prefVersion } = await resolveEffectivePreferences(
    {
      auth: params.auth,
      requestStayTier: params.input.stayTier,
      requestTransportMode: params.input.transportMode,
      requestPace: params.input.pace,
      getPreferencesFn: deps.getPreferencesFn,
    }
  );

  const curatedSpots = row.curatedSpots ?? [];
  const spotBySlug = new Map(curatedSpots.map((spot) => [spot.slug, spot]));

  const promptContext = buildWhitelistedCopilotContext({
    originCity: params.input.originCity,
    destinationSlug: row.slug,
    destinationName: row.name,
    nights: params.input.nights,
    travelersCount: params.input.travelersCount,
    instruction: params.input.instruction,
    effectivePrefs,
    currentDays: params.input.currentDays,
    curatedSpots,
  });

  const actorKey = resolveQuotaActorKey({
    auth: params.auth,
    guestToken: params.guestToken,
    clientIp: params.clientIp,
  });
  const cacheScope: "actor" | "public" = params.auth && optInConsent ? "actor" : "public";
  const cacheKey = buildPlannerCacheKey({
    auth: params.auth,
    optInConsent,
    prefVersion,
    operation: "generate_plan",
    normalizedContext: promptContext,
  });

  const { result: patch, aiMeta } =
    await executeWithQuotaAndFallback<AiCopilotPatchOutput>({
      actorKey,
      cacheKey,
      cacheScope,
      consentApplied: optInConsent,
      primary,
      fallback,
      cacheStore,
      counterFn: deps.counterFn,
      runProvider: (provider) => provider.suggestPlanRefinement(promptContext),
    });

  const usedAi = aiMeta.provider !== "deterministic";
  const baseDate =
    params.startDate ?? params.input.startDate ?? new Date().toISOString().slice(0, 10);

  const proposedDays: PlannedDayDto[] = patch.days
    .sort((a, b) => a.dayNumber - b.dayNumber)
    .slice(0, params.input.nights + 1)
    .map((day, idx) => ({
      dayNumber: idx + 1,
      tripDate: addUtcDaysIso(baseDate, idx),
      theme: day.theme,
      stops: day.stops.map((stop, stopIdx) => {
        const spot = stop.curatedSpotSlug
          ? spotBySlug.get(stop.curatedSpotSlug)
          : undefined;
        return {
          sortOrder: stopIdx + 1,
          timeSlot: stop.timeSlot,
          curatedSpotSlug: spot ? spot.slug : null,
          title: spot ? spot.name : stop.title,
          notes: stop.notes,
          lat: spot ? spot.lat : row.lat,
          lng: spot ? spot.lng : row.lng,
          isAiGenerated: usedAi,
        };
      }),
    }));

  return {
    applied: false,
    requiresUserApproval: true,
    destinationSlug: row.slug,
    summary: patch.summary,
    changeNotes: patch.changeNotes,
    proposedDays,
    aiMeta,
  };
}
