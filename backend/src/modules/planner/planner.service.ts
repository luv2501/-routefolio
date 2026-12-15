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
  extractRequestedDayNumber,
  matchAttractionFromInstruction,
  normalizeAttractionText,
} from "./attractionMatcher.js";
import {
  getDestinationWeather,
  type DestinationWeatherDto,
} from "../discovery/weather.service.js";
import {
  buildWhitelistedBudgetMatchContext,
  buildWhitelistedCopilotContext,
  buildWhitelistedGeneratePlanContext,
  type GroundedInventoryPromptHint,
  type GroundedRoutingPromptHint,
  type GroundedWeatherPromptHint,
  type WhitelistedPlannerPreferences,
} from "./aiPrivacy.js";
import {
  AiProviderError,
  ChainedAiPlannerProvider,
  createGroqPlannerProvider,
  createOpenRouterPlannerProvider,
  createPrimaryAiProvider,
  DeterministicPlannerProvider,
  GeminiPlannerProvider,
  type PlannerAiProvider,
  type PlannerAiProviderName,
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
  getWeatherFn?: (params: {
    slug: string;
    name: string;
    lat: number;
    lng: number;
    startDate?: string | null;
    endDate?: string | null;
  }) => Promise<DestinationWeatherDto>;
}

export interface PlannerAiMeta {
  provider: PlannerAiProviderName;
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
  isUnverified?: boolean;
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
  hasChanges: boolean;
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

const ISLAND_SLUGS = new Set([
  "havelock-island",
  "neil-island",
  "port-blair",
  "agatti-island",
  "bangaram",
  "minicoy",
  "kavaratti",
]);

function buildGroundedInventoryAndRoutingHints(params: {
  destinationSlug: string;
  nearestHubCity: string;
  breakdown: BudgetEstimateBreakdown;
}): {
  groundedInventory: GroundedInventoryPromptHint;
  routingContext: GroundedRoutingPromptHint;
} {
  const tr = params.breakdown.sampleTransport;
  const gatewayParts = [
    tr.originCode && tr.arrivalCode
      ? `${tr.originCode}->${tr.arrivalCode}`
      : `${tr.originCity}->${tr.arrivalCity ?? params.destinationSlug}`,
    tr.arrivalTerminal,
    tr.onwardTransferNote,
  ].filter(Boolean);

  const isIslandOrFerryConnected =
    ISLAND_SLUGS.has(params.destinationSlug.toLowerCase()) ||
    /ferry|boat|seaplane/i.test(tr.onwardTransferNote ?? "");

  return {
    groundedInventory: {
      stayName: params.breakdown.sampleHotel.name,
      stayTier: params.breakdown.stayTier,
      transportMode: tr.mode,
      transportCarrier: tr.carrierName,
      gatewaySummary: gatewayParts.join(" · ").slice(0, 180) || null,
      pricingNote: "sandbox_estimates_only",
    },
    routingContext: {
      isIslandOrFerryConnected,
      transferNote:
        tr.onwardTransferNote ??
        `Arrive via ${tr.arrivalCity ?? params.nearestHubCity} (${tr.mode.toLowerCase()}) and follow local road transfers.`,
    },
  };
}

async function resolveOptionalWeatherHint(params: {
  slug: string;
  name: string;
  lat: number;
  lng: number;
  startDate?: string;
  endDate?: string;
  getWeatherFn?: PlannerServiceDependencies["getWeatherFn"];
}): Promise<GroundedWeatherPromptHint | undefined> {
  if (!params.getWeatherFn && env.nodeEnv === "test") {
    return undefined;
  }
  const loader = params.getWeatherFn ?? getDestinationWeather;
  try {
    const weather = await Promise.race([
      loader({
        slug: params.slug,
        name: params.name,
        lat: params.lat,
        lng: params.lng,
        startDate: params.startDate,
        endDate: params.endDate,
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1800)),
    ]);
    if (!weather || weather.status !== "ok") return undefined;

    const matchingDays =
      params.startDate && params.endDate
        ? weather.daily.filter(
            (d) => d.date >= params.startDate! && d.date <= params.endDate!
          )
        : weather.daily.slice(0, 4);

    if (matchingDays.length === 0) {
      return {
        withinForecastWindow: false,
        summary:
          "Trip dates sit beyond Open-Meteo 16-day horizon; rely on seasonal norms.",
        tempRangeC: null,
        maxRainChancePct: null,
      };
    }

    const minC = Math.min(...matchingDays.map((d) => d.minTempC));
    const maxC = Math.max(...matchingDays.map((d) => d.maxTempC));
    const rainValues = matchingDays
      .map((d) => d.rainProbPct)
      .filter((v): v is number => typeof v === "number");
    const maxRain = rainValues.length > 0 ? Math.max(...rainValues) : null;

    return {
      withinForecastWindow: true,
      summary: weather.current
        ? `Currently ${weather.current.tempC}°C (${weather.current.conditionLabel}).`
        : "Open-Meteo 16-day forecast active.",
      tempRangeC: `${minC}–${maxC}°C`,
      maxRainChancePct: maxRain,
    };
  } catch {
    return undefined;
  }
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
      provider?: PlannerAiProviderName;
      model?: string;
    };
    if (entry.result) {
      const provider = entry.provider ?? params.fallback.name;
      return {
        result: entry.result,
        aiMeta: {
          provider,
          model: entry.model ?? params.fallback.model,
          cached: true,
          cacheScope: params.cacheScope,
          fallbackUsed: provider === params.fallback.name,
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
        const served = params.primary.getServedMeta?.() ?? {
          provider: params.primary.name,
          model: params.primary.model,
        };
        await params.cacheStore.set(
          params.cacheKey,
          {
            provider: served.provider,
            model: served.model,
            result,
          },
          env.aiCacheTtlSeconds
        );
        return {
          result,
          aiMeta: {
            provider: served.provider,
            model: served.model,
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
  activeModel: string;
  fallbackProvider: string;
  liveAiAvailable: boolean;
  configuredProviders: PlannerAiProviderName[];
  geminiConfigured: boolean;
  groqConfigured: boolean;
  openrouterConfigured: boolean;
  geminiModel: string;
  freeTierOnly: true;
  quotas: {
    actorRpm: number;
    actorDaily: number;
    globalRpm: number;
    globalDaily: number;
  };
} {
  const primary = deps?.primaryProvider ?? createPrimaryAiProvider();
  const gemini = new GeminiPlannerProvider();
  const groq = createGroqPlannerProvider();
  const openrouter = createOpenRouterPlannerProvider();

  const configuredProviders: PlannerAiProviderName[] =
    primary instanceof ChainedAiPlannerProvider
      ? primary.configuredProviders.map((p) => p.name)
      : primary.isConfigured()
        ? [primary.name]
        : [];

  const configured = primary.isConfigured();
  return {
    activePrimaryProvider: configured ? primary.name : "deterministic",
    activeModel: configured ? primary.model : "deterministic-indian-planner-v1",
    fallbackProvider: "deterministic",
    liveAiAvailable: configured,
    configuredProviders,
    geminiConfigured: gemini.isConfigured(),
    groqConfigured: groq.isConfigured(),
    openrouterConfigured: openrouter.isConfigured(),
    geminiModel: gemini.model,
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
  const primary = deps.primaryProvider ?? createPrimaryAiProvider();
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
          originCode: true,
          originTerminal: true,
          arrivalCity: true,
          arrivalCode: true,
          arrivalTerminal: true,
          onwardTransferNote: true,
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
  const primary = deps.primaryProvider ?? createPrimaryAiProvider();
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
          originCode: true,
          originTerminal: true,
          arrivalCity: true,
          arrivalCode: true,
          arrivalTerminal: true,
          onwardTransferNote: true,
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
  if (
    params.input.hotelId &&
    !row.sandboxHotels.some((h) => h.id === params.input.hotelId)
  ) {
    throw new AppError(
      400,
      "INVALID_INVENTORY_SELECTION",
      "Selected sandbox stay does not belong to this destination or is inactive."
    );
  }
  if (
    params.input.transportId &&
    !row.sandboxTransports.some((t) => t.id === params.input.transportId)
  ) {
    throw new AppError(
      400,
      "INVALID_INVENTORY_SELECTION",
      "Selected sandbox transport route does not belong to this destination or is inactive."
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

  const budgetBreakdown = computeStayAndTravelEstimate({
    destination: row,
    hotels: row.sandboxHotels,
    transports: row.sandboxTransports,
    originCity: params.input.originCity,
    nights,
    travelersCount: params.input.travelersCount,
    stayTier: effectivePrefs.stayTier,
    transportMode: effectivePrefs.transportMode,
    selectedHotelId: params.input.hotelId ?? null,
    selectedTransportId: params.input.transportId ?? null,
  });

  const curatedSpots = row.curatedSpots ?? [];
  const spotBySlug = new Map(curatedSpots.map((spot) => [spot.slug, spot]));
  const travelMonth = resolvePlannerMonth(params.input.startDate);

  const { groundedInventory, routingContext } = buildGroundedInventoryAndRoutingHints({
    destinationSlug: row.slug,
    nearestHubCity: row.nearestHubCity,
    breakdown: budgetBreakdown,
  });
  const weatherContext = await resolveOptionalWeatherHint({
    slug: row.slug,
    name: row.name,
    lat: row.lat,
    lng: row.lng,
    startDate: params.input.startDate,
    endDate: params.input.endDate,
    getWeatherFn: deps.getWeatherFn,
  });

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
    groundedInventory,
    weatherContext,
    routingContext,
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
  const primary = deps.primaryProvider ?? createPrimaryAiProvider();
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
          originCode: true,
          originTerminal: true,
          arrivalCity: true,
          arrivalCode: true,
          arrivalTerminal: true,
          onwardTransferNote: true,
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
  const baseDate =
    params.startDate ?? params.input.startDate ?? new Date().toISOString().slice(0, 10);
  const copilotEndDate = addUtcDaysIso(baseDate, params.input.nights);

  const breakdown = computeStayAndTravelEstimate({
    destination: row,
    hotels: row.sandboxHotels,
    transports: row.sandboxTransports,
    originCity: params.input.originCity,
    nights: params.input.nights,
    travelersCount: params.input.travelersCount,
    stayTier: effectivePrefs.stayTier,
    transportMode: effectivePrefs.transportMode,
  });

  const { groundedInventory, routingContext } = buildGroundedInventoryAndRoutingHints({
    destinationSlug: row.slug,
    nearestHubCity: row.nearestHubCity,
    breakdown,
  });

  const weatherContext = await resolveOptionalWeatherHint({
    slug: row.slug,
    name: row.name,
    lat: row.lat,
    lng: row.lng,
    startDate: baseDate,
    endDate: copilotEndDate,
    getWeatherFn: deps.getWeatherFn,
  });

  const promptContext = buildWhitelistedCopilotContext({
    originCity: params.input.originCity,
    destinationSlug: row.slug,
    destinationName: row.name,
    nights: params.input.nights,
    travelersCount: params.input.travelersCount,
    budgetPaise: params.input.budgetPaise ?? breakdown.estStayTravelPaise,
    instruction: params.input.instruction,
    effectivePrefs,
    groundedInventory,
    weatherContext,
    routingContext,
    destinationActivities: row.activities,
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
    operation: "copilot_suggest",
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
  const requestedDay = extractRequestedDayNumber(
    params.input.instruction,
    params.input.currentDays.length
  );
  const isCrossDayMove = /\b(to\s+day\s*\d+|between\s+days?|from\s+day\s*\d+)\b/i.test(
    params.input.instruction
  );

  // Enforce global scope & duplicate safety before presenting any proposal (Live AI or Fallback)
  const seenSlugsPost = new Set<string>();
  const seenTitlesPost = new Set<string>();
  const rawProposedDays: PlannedDayDto[] = patch.days
    .sort((a, b) => a.dayNumber - b.dayNumber)
    .slice(0, params.input.nights + 1)
    .map((day, idx) => {
      const dayNum = idx + 1;
      const inputDay = params.input.currentDays.find((d) => d.dayNumber === dayNum);

      // Protect non-requested days from unrelated AI mutations
      if (
        requestedDay !== null &&
        requestedDay >= 1 &&
        requestedDay <= params.input.currentDays.length &&
        !isCrossDayMove &&
        dayNum !== requestedDay &&
        inputDay
      ) {
        return {
          dayNumber: dayNum,
          tripDate: addUtcDaysIso(baseDate, idx),
          theme: inputDay.theme,
          stops: inputDay.stops.map((s, sIdx) => {
            const spot = s.curatedSpotSlug
              ? spotBySlug.get(s.curatedSpotSlug)
              : undefined;
            const isUnverified = !spot && Boolean(s.isUnverified);
            if (spot) seenSlugsPost.add(spot.slug);
            seenTitlesPost.add(normalizeAttractionText(spot ? spot.name : s.title));
            return {
              sortOrder: sIdx + 1,
              timeSlot: s.timeSlot,
              curatedSpotSlug: spot ? spot.slug : null,
              title: spot ? spot.name : s.title,
              notes: s.notes,
              lat: spot ? spot.lat : isUnverified ? null : row.lat,
              lng: spot ? spot.lng : isUnverified ? null : row.lng,
              isAiGenerated: false,
              isUnverified,
            };
          }),
        };
      }

      return {
        dayNumber: dayNum,
        tripDate: addUtcDaysIso(baseDate, idx),
        theme: day.theme,
        stops: day.stops.map((stop, stopIdx) => {
          const spot =
            stop.curatedSpotSlug && !seenSlugsPost.has(stop.curatedSpotSlug)
              ? spotBySlug.get(stop.curatedSpotSlug)
              : undefined;
          const cleanTitle = spot ? spot.name : stop.title;
          const titleKey = normalizeAttractionText(cleanTitle);
          const dedupedSpot = spot && !seenTitlesPost.has(titleKey) ? spot : undefined;
          if (dedupedSpot) seenSlugsPost.add(dedupedSpot.slug);
          seenTitlesPost.add(titleKey);
          const isUnverified = !dedupedSpot && Boolean(stop.isUnverified);
          return {
            sortOrder: stopIdx + 1,
            timeSlot: stop.timeSlot,
            curatedSpotSlug: dedupedSpot ? dedupedSpot.slug : null,
            title: cleanTitle,
            notes: stop.notes,
            // Never fabricate coordinates for unverified non-catalog place recommendations
            lat: dedupedSpot ? dedupedSpot.lat : isUnverified ? null : row.lat,
            lng: dedupedSpot ? dedupedSpot.lng : isUnverified ? null : row.lng,
            isAiGenerated: usedAi,
            isUnverified,
          };
        }),
      };
    });

  // Guard Live AI / fallback outputs against out-of-range days or ambiguous generic references
  const allScheduledRefs = params.input.currentDays.flatMap((d) =>
    d.stops.map((s, sIdx) => ({
      id: `${d.dayNumber}:${sIdx}`,
      slug: s.curatedSpotSlug ?? null,
      title: s.title,
      dayNumber: d.dayNumber,
      meta: { dayNumber: d.dayNumber },
    }))
  );
  const needsDisambiguation =
    /\b(remove|delete|drop|skip|omit|replace|swap|move|shift)\b/i.test(
      params.input.instruction
    )
      ? matchAttractionFromInstruction(
          params.input.instruction.split(/\b(?:with|for|to|by)\b/i)[0] ??
            params.input.instruction,
          requestedDay !== null
            ? allScheduledRefs.filter((c) => c.dayNumber === requestedDay)
            : allScheduledRefs
        )
      : ({ status: "none" } as const);

  const isInvalidDayRequest =
    requestedDay !== null &&
    (requestedDay < 1 || requestedDay > params.input.currentDays.length);
  const rejectMutation =
    isInvalidDayRequest || needsDisambiguation.status === "ambiguous";

  const proposedDays: PlannedDayDto[] = rejectMutation
    ? params.input.currentDays.map((d, idx) => ({
        dayNumber: idx + 1,
        tripDate: addUtcDaysIso(baseDate, idx),
        theme: d.theme,
        stops: d.stops.map((s, sIdx) => {
          const spot = s.curatedSpotSlug ? spotBySlug.get(s.curatedSpotSlug) : undefined;
          const isUnverified = !spot && Boolean(s.isUnverified);
          return {
            sortOrder: sIdx + 1,
            timeSlot: s.timeSlot,
            curatedSpotSlug: spot ? spot.slug : null,
            title: spot ? spot.name : s.title,
            notes: s.notes,
            lat: spot ? spot.lat : isUnverified ? null : row.lat,
            lng: spot ? spot.lng : isUnverified ? null : row.lng,
            isAiGenerated: false,
            isUnverified,
          };
        }),
      }))
    : rawProposedDays;

  const finalSummary =
    needsDisambiguation.status === "ambiguous"
      ? needsDisambiguation.reason
      : patch.summary;
  const finalChangeNotes =
    needsDisambiguation.status === "ambiguous"
      ? [needsDisambiguation.reason]
      : patch.changeNotes;

  const currentFingerprint = JSON.stringify(
    params.input.currentDays.map((d) => ({
      dayNumber: d.dayNumber,
      stops: d.stops.map((s) => ({
        timeSlot: s.timeSlot,
        title: normalizeAttractionText(s.title),
      })),
    }))
  );
  const proposedFingerprint = JSON.stringify(
    proposedDays.map((d) => ({
      dayNumber: d.dayNumber,
      stops: d.stops.map((s) => ({
        timeSlot: s.timeSlot,
        title: normalizeAttractionText(s.title),
      })),
    }))
  );
  const hasChanges = !rejectMutation && currentFingerprint !== proposedFingerprint;

  return {
    applied: false,
    requiresUserApproval: true,
    hasChanges,
    destinationSlug: row.slug,
    summary: finalSummary,
    changeNotes: finalChangeNotes,
    proposedDays,
    aiMeta,
  };
}
