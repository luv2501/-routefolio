import type {
  BestMonthCode,
  DestinationCategoryCode,
  IndiaRegionCode,
} from "../destinations/destinations.schema.js";
import type {
  PlannerTransportMode,
  StayTierCode,
  TripPaceCode,
} from "./planner.schema.js";

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const INDIAN_PHONE_RE = /(?:\+91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}\b/g;
const PAN_RE = /\b[A-Z]{5}\d{4}[A-Z]\b/g;
const LONG_DIGIT_RUN_RE = /\b\d{12,19}\b/g;

export interface WhitelistedPlannerPreferences {
  stayTier: StayTierCode;
  transportMode: PlannerTransportMode;
  pace: TripPaceCode;
  interests: string[];
}

export interface WhitelistedBudgetMatchPromptContext {
  operation: "budget_match";
  constraints: {
    originCity: string;
    budgetRupees: number;
    nights: number;
    travelersCount: number;
    month: BestMonthCode | null;
    category: DestinationCategoryCode | null;
    region: IndiaRegionCode | null;
    stayTier: StayTierCode;
    transportMode: PlannerTransportMode;
    pace: TripPaceCode;
    interestTags: string[];
  };
  candidates: Array<{
    slug: string;
    name: string;
    state: string;
    region: IndiaRegionCode;
    category: DestinationCategoryCode;
    bestMonths: string[];
    idealNightsMin: number;
    idealNightsMax: number;
    estStayTravelRupees: number;
    withinBudget: boolean;
    activities: string[];
    summary: string;
  }>;
}

export interface GroundedInventoryPromptHint {
  stayName: string;
  stayTier: StayTierCode;
  transportMode: PlannerTransportMode;
  transportCarrier: string;
  gatewaySummary: string | null;
  pricingNote: "sandbox_estimates_only";
}

export interface GroundedWeatherPromptHint {
  withinForecastWindow: boolean;
  summary: string | null;
  tempRangeC: string | null;
  maxRainChancePct: number | null;
}

export interface GroundedRoutingPromptHint {
  isIslandOrFerryConnected: boolean;
  transferNote: string;
}

export interface WhitelistedGeneratePlanPromptContext {
  operation: "generate_plan";
  constraints: {
    originCity: string;
    destinationSlug: string;
    destinationName: string;
    state: string;
    nights: number;
    daysCount: number;
    travelersCount: number;
    travelMonth: BestMonthCode;
    budgetRupees: number | null;
    estStayTravelRupees: number;
    stayTier: StayTierCode;
    transportMode: PlannerTransportMode;
    pace: TripPaceCode;
    interestTags: string[];
  };
  groundedInventory?: GroundedInventoryPromptHint;
  weatherContext?: GroundedWeatherPromptHint;
  routingContext?: GroundedRoutingPromptHint;
  curatedSpots: Array<{
    slug: string;
    name: string;
    category: string;
    description: string;
    defaultDurationMins: number;
  }>;
}

export interface WhitelistedCopilotPromptContext {
  operation: "copilot_suggest";
  constraints: {
    originCity: string;
    destinationSlug: string;
    destinationName: string;
    nights: number;
    daysCount: number;
    travelersCount: number;
    budgetRupees: number | null;
    stayTier: StayTierCode;
    transportMode: PlannerTransportMode;
    pace: TripPaceCode;
    interestTags: string[];
  };
  groundedInventory?: GroundedInventoryPromptHint;
  weatherContext?: GroundedWeatherPromptHint;
  routingContext?: GroundedRoutingPromptHint;
  destinationActivities: string[];
  instruction: string;
  currentDays: Array<{
    dayNumber: number;
    theme: string;
    stops: Array<{
      timeSlot: "Morning" | "Afternoon" | "Evening";
      curatedSpotSlug: string | null;
      title: string;
    }>;
  }>;
  curatedSpots: Array<{
    slug: string;
    name: string;
    category: string;
    description: string;
    defaultDurationMins: number;
  }>;
}

/**
 * Defense-in-depth text scrubber removing accidental emails, Indian phone numbers,
 * PAN strings, and card/Aadhaar-length digit sequences.
 */
export function scrubPiiText(raw: string): string {
  return raw
    .replace(EMAIL_RE, "[redacted-email]")
    .replace(INDIAN_PHONE_RE, "[redacted-phone]")
    .replace(PAN_RE, "[redacted-id]")
    .replace(LONG_DIGIT_RUN_RE, "[redacted-number]")
    .trim();
}

/**
 * Checks serialized prompt JSON for common PII patterns before external dispatch.
 */
export function containsPiiSignals(serialized: string): boolean {
  EMAIL_RE.lastIndex = 0;
  INDIAN_PHONE_RE.lastIndex = 0;
  PAN_RE.lastIndex = 0;
  LONG_DIGIT_RUN_RE.lastIndex = 0;
  return (
    EMAIL_RE.test(serialized) ||
    INDIAN_PHONE_RE.test(serialized) ||
    PAN_RE.test(serialized) ||
    LONG_DIGIT_RUN_RE.test(serialized)
  );
}

/**
 * Constructs a strictly non-PII prompt context for Budget-First recommendations.
 * Never reads or forwards user IDs, emails, display names, phone numbers, or tokens.
 */
export function buildWhitelistedBudgetMatchContext(params: {
  originCity: string;
  budgetPaise: number;
  nights: number;
  travelersCount: number;
  month: BestMonthCode | null;
  category: DestinationCategoryCode | null;
  region: IndiaRegionCode | null;
  effectivePrefs: WhitelistedPlannerPreferences;
  candidates: Array<{
    slug: string;
    name: string;
    state: string;
    region: IndiaRegionCode;
    category: DestinationCategoryCode;
    bestMonths: string[];
    idealNightsMin: number;
    idealNightsMax: number;
    estStayTravelPaise: number;
    withinBudget: boolean;
    activities: string[];
    summary: string;
  }>;
}): WhitelistedBudgetMatchPromptContext {
  const safeInterests = params.effectivePrefs.interests
    .map((tag) => scrubPiiText(tag).toLowerCase())
    .filter((tag) => tag.length >= 2 && tag.length <= 32)
    .slice(0, 8);

  return {
    operation: "budget_match",
    constraints: {
      originCity: scrubPiiText(params.originCity).slice(0, 64),
      budgetRupees: Math.round(params.budgetPaise / 100),
      nights: params.nights,
      travelersCount: params.travelersCount,
      month: params.month,
      category: params.category,
      region: params.region,
      stayTier: params.effectivePrefs.stayTier,
      transportMode: params.effectivePrefs.transportMode,
      pace: params.effectivePrefs.pace,
      interestTags: safeInterests,
    },
    candidates: params.candidates.map((c) => ({
      slug: c.slug,
      name: c.name,
      state: c.state,
      region: c.region,
      category: c.category,
      bestMonths: c.bestMonths.slice(0, 12),
      idealNightsMin: c.idealNightsMin,
      idealNightsMax: c.idealNightsMax,
      estStayTravelRupees: Math.round(c.estStayTravelPaise / 100),
      withinBudget: c.withinBudget,
      activities: c.activities.slice(0, 4),
      summary: scrubPiiText(c.summary).slice(0, 180),
    })),
  };
}

/**
 * Constructs a strictly non-PII prompt context for Destination-First plan generation.
 */
export function buildWhitelistedGeneratePlanContext(params: {
  originCity: string;
  destinationSlug: string;
  destinationName: string;
  state: string;
  nights: number;
  travelersCount: number;
  travelMonth: BestMonthCode;
  budgetPaise: number | null;
  estStayTravelPaise: number;
  effectivePrefs: WhitelistedPlannerPreferences;
  groundedInventory?: GroundedInventoryPromptHint;
  weatherContext?: GroundedWeatherPromptHint;
  routingContext?: GroundedRoutingPromptHint;
  curatedSpots: Array<{
    slug: string;
    name: string;
    category: string;
    description: string;
    defaultDurationMins: number;
  }>;
}): WhitelistedGeneratePlanPromptContext {
  const safeInterests = params.effectivePrefs.interests
    .map((tag) => scrubPiiText(tag).toLowerCase())
    .filter((tag) => tag.length >= 2 && tag.length <= 32)
    .slice(0, 8);

  return {
    operation: "generate_plan",
    constraints: {
      originCity: scrubPiiText(params.originCity).slice(0, 64),
      destinationSlug: params.destinationSlug,
      destinationName: params.destinationName,
      state: params.state,
      nights: params.nights,
      daysCount: params.nights + 1,
      travelersCount: params.travelersCount,
      travelMonth: params.travelMonth,
      budgetRupees:
        params.budgetPaise !== null ? Math.round(params.budgetPaise / 100) : null,
      estStayTravelRupees: Math.round(params.estStayTravelPaise / 100),
      stayTier: params.effectivePrefs.stayTier,
      transportMode: params.effectivePrefs.transportMode,
      pace: params.effectivePrefs.pace,
      interestTags: safeInterests,
    },
    ...(params.groundedInventory ? { groundedInventory: params.groundedInventory } : {}),
    ...(params.weatherContext ? { weatherContext: params.weatherContext } : {}),
    ...(params.routingContext ? { routingContext: params.routingContext } : {}),
    curatedSpots: params.curatedSpots.slice(0, 14).map((spot) => ({
      slug: spot.slug,
      name: spot.name,
      category: spot.category,
      description: scrubPiiText(spot.description).slice(0, 180),
      defaultDurationMins: spot.defaultDurationMins,
    })),
  };
}

/**
 * Constructs a strictly non-PII prompt context for Copilot itinerary refinement suggestions.
 * Scrubs free-text instructions and stops before allowing external AI dispatch.
 */
export function buildWhitelistedCopilotContext(params: {
  originCity: string;
  destinationSlug: string;
  destinationName: string;
  nights: number;
  travelersCount: number;
  budgetPaise?: number | null;
  instruction: string;
  effectivePrefs: WhitelistedPlannerPreferences;
  groundedInventory?: GroundedInventoryPromptHint;
  weatherContext?: GroundedWeatherPromptHint;
  routingContext?: GroundedRoutingPromptHint;
  destinationActivities?: string[];
  currentDays: Array<{
    dayNumber: number;
    theme: string;
    stops: Array<{
      timeSlot: "Morning" | "Afternoon" | "Evening";
      curatedSpotSlug?: string | null;
      title: string;
      notes: string;
    }>;
  }>;
  curatedSpots: Array<{
    slug: string;
    name: string;
    category: string;
    description: string;
    defaultDurationMins: number;
  }>;
}): WhitelistedCopilotPromptContext {
  const safeInterests = params.effectivePrefs.interests
    .map((tag) => scrubPiiText(tag).toLowerCase())
    .filter((tag) => tag.length >= 2 && tag.length <= 32)
    .slice(0, 8);

  return {
    operation: "copilot_suggest",
    constraints: {
      originCity: scrubPiiText(params.originCity).slice(0, 64),
      destinationSlug: params.destinationSlug,
      destinationName: params.destinationName,
      nights: params.nights,
      daysCount: params.nights + 1,
      travelersCount: params.travelersCount,
      budgetRupees:
        typeof params.budgetPaise === "number"
          ? Math.round(params.budgetPaise / 100)
          : null,
      stayTier: params.effectivePrefs.stayTier,
      transportMode: params.effectivePrefs.transportMode,
      pace: params.effectivePrefs.pace,
      interestTags: safeInterests,
    },
    ...(params.groundedInventory ? { groundedInventory: params.groundedInventory } : {}),
    ...(params.weatherContext ? { weatherContext: params.weatherContext } : {}),
    ...(params.routingContext ? { routingContext: params.routingContext } : {}),
    destinationActivities: (params.destinationActivities ?? [])
      .map((a) => scrubPiiText(a).slice(0, 120))
      .filter(Boolean)
      .slice(0, 6),
    instruction: scrubPiiText(params.instruction).slice(0, 280),
    currentDays: params.currentDays.map((day) => ({
      dayNumber: day.dayNumber,
      theme: scrubPiiText(day.theme).slice(0, 100),
      stops: day.stops.map((s) => ({
        timeSlot: s.timeSlot,
        curatedSpotSlug: s.curatedSpotSlug ?? null,
        title: scrubPiiText(s.title).slice(0, 120),
      })),
    })),
    curatedSpots: params.curatedSpots.slice(0, 14).map((spot) => ({
      slug: spot.slug,
      name: spot.name,
      category: spot.category,
      description: scrubPiiText(spot.description).slice(0, 180),
      defaultDurationMins: spot.defaultDurationMins,
    })),
  };
}
