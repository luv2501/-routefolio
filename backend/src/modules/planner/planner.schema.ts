import { z } from "zod";
import {
  BEST_MONTH_CODES,
  DESTINATION_CATEGORIES,
  INDIA_REGIONS,
} from "../destinations/destinations.schema.js";

export const STAY_TIERS = ["BUDGET", "BALANCED", "COMFORT"] as const;
export type StayTierCode = (typeof STAY_TIERS)[number];

export const PLANNER_TRANSPORT_MODES = ["ANY", "FLIGHT", "TRAIN", "BUS"] as const;
export type PlannerTransportMode = (typeof PLANNER_TRANSPORT_MODES)[number];

export const TRIP_PACES = ["RELAXED", "BALANCED", "FAST"] as const;
export type TripPaceCode = (typeof TRIP_PACES)[number];

export const STOP_TIME_SLOTS = ["Morning", "Afternoon", "Evening"] as const;
export type StopTimeSlot = (typeof STOP_TIME_SLOTS)[number];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function parseUtcDate(value: string): Date | null {
  if (!ISO_DATE_RE.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  if (parsed.toISOString().slice(0, 10) !== value) return null;
  return parsed;
}

export function computeDateDiffNights(startDate: string, endDate: string): number {
  const start = parseUtcDate(startDate);
  const end = parseUtcDate(endDate);
  if (!start || !end) return 0;
  return Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
}

export const budgetMatchRequestSchema = z
  .object({
    originCity: z.string().trim().min(2).max(64),
    budgetPaise: z.number().int().min(200_000).max(100_000_000),
    nights: z.number().int().min(1).max(14).default(3),
    travelersCount: z.number().int().min(1).max(8).default(2),
    month: z.enum(BEST_MONTH_CODES).optional(),
    category: z.enum(DESTINATION_CATEGORIES).optional(),
    region: z.enum(INDIA_REGIONS).optional(),
    stayTier: z.enum(STAY_TIERS).optional(),
    transportMode: z.enum(PLANNER_TRANSPORT_MODES).optional(),
    maxResults: z.number().int().min(1).max(8).default(5),
  })
  .strict();

export type BudgetMatchRequestInput = z.infer<typeof budgetMatchRequestSchema>;

export const generatePlanRequestSchema = z
  .object({
    destinationSlug: z.string().trim().min(1).max(100).regex(SLUG_RE),
    originCity: z.string().trim().min(2).max(64),
    startDate: z
      .string()
      .trim()
      .refine(
        (v) => parseUtcDate(v) !== null,
        "startDate must be a valid YYYY-MM-DD date"
      ),
    endDate: z
      .string()
      .trim()
      .refine((v) => parseUtcDate(v) !== null, "endDate must be a valid YYYY-MM-DD date"),
    travelersCount: z.number().int().min(1).max(8).default(2),
    budgetPaise: z.number().int().min(200_000).max(100_000_000).optional(),
    stayTier: z.enum(STAY_TIERS).optional(),
    transportMode: z.enum(PLANNER_TRANSPORT_MODES).optional(),
    pace: z.enum(TRIP_PACES).optional(),
    hotelId: z.string().uuid().optional(),
    transportId: z.string().uuid().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const nights = computeDateDiffNights(data.startDate, data.endDate);
    if (nights < 1) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "endDate must be at least 1 day after startDate.",
      });
    } else if (nights > 14) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "Trip duration cannot exceed 14 nights.",
      });
    }
  });

export type GeneratePlanRequestInput = z.infer<typeof generatePlanRequestSchema>;

export const aiBudgetRecommendationItemSchema = z
  .object({
    slug: z.string().trim().min(1).max(100),
    whyRecommended: z.string().trim().min(12).max(320),
    highlights: z.array(z.string().trim().min(2).max(100)).min(1).max(3),
  })
  .strict();

export const aiBudgetRecommendationOutputSchema = z
  .object({
    recommendations: z.array(aiBudgetRecommendationItemSchema).min(1).max(8),
  })
  .strict();

export type AiBudgetRecommendationOutput = z.infer<
  typeof aiBudgetRecommendationOutputSchema
>;

export const aiPlanStopOutputSchema = z
  .object({
    timeSlot: z.enum(STOP_TIME_SLOTS),
    curatedSpotSlug: z.string().trim().min(1).max(120).nullable().optional(),
    title: z.string().trim().min(3).max(120),
    notes: z.string().trim().min(8).max(260),
    isUnverified: z.boolean().optional(),
  })
  .strict();

export const aiPlanDayOutputSchema = z
  .object({
    dayNumber: z.number().int().min(1).max(15),
    theme: z.string().trim().min(3).max(100),
    stops: z.array(aiPlanStopOutputSchema).min(1).max(4),
  })
  .strict();

export const aiDestinationPlanOutputSchema = z
  .object({
    recommendationReason: z.string().trim().min(12).max(320),
    days: z.array(aiPlanDayOutputSchema).min(1).max(15),
  })
  .strict();

export type AiDestinationPlanOutput = z.infer<typeof aiDestinationPlanOutputSchema>;

export const copilotInputDaySchema = z
  .object({
    dayNumber: z.number().int().min(1).max(15),
    theme: z.string().trim().min(1).max(140),
    stops: z
      .array(
        z
          .object({
            timeSlot: z.enum(STOP_TIME_SLOTS),
            curatedSpotSlug: z.string().trim().min(1).max(120).nullable().optional(),
            title: z.string().trim().min(1).max(160),
            notes: z.string().trim().min(1).max(600),
            isUnverified: z.boolean().optional(),
          })
          .strict()
      )
      .min(1)
      .max(6),
  })
  .strict();

export const copilotRequestSchema = z
  .object({
    destinationSlug: z.string().trim().min(1).max(100).regex(SLUG_RE),
    originCity: z.string().trim().min(2).max(64),
    startDate: z
      .string()
      .trim()
      .refine(
        (v) => parseUtcDate(v) !== null,
        "startDate must be a valid YYYY-MM-DD date"
      )
      .optional(),
    nights: z.number().int().min(1).max(14),
    travelersCount: z.number().int().min(1).max(8).default(2),
    budgetPaise: z.number().int().min(200_000).max(100_000_000).optional(),
    instruction: z.string().trim().min(3).max(280),
    stayTier: z.enum(STAY_TIERS).optional(),
    transportMode: z.enum(PLANNER_TRANSPORT_MODES).optional(),
    pace: z.enum(TRIP_PACES).optional(),
    currentDays: z.array(copilotInputDaySchema).min(1).max(15),
  })
  .strict();

export type CopilotRequestInput = z.infer<typeof copilotRequestSchema>;

export const aiCopilotPatchOutputSchema = z
  .object({
    summary: z.string().trim().min(8).max(260),
    changeNotes: z.array(z.string().trim().min(4).max(160)).min(1).max(4),
    days: z.array(aiPlanDayOutputSchema).min(1).max(15),
  })
  .strict();

export type AiCopilotPatchOutput = z.infer<typeof aiCopilotPatchOutputSchema>;
