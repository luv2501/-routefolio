import { z } from "zod";
import {
  PLANNER_TRANSPORT_MODES,
  STAY_TIERS,
  STOP_TIME_SLOTS,
  TRIP_PACES,
  computeDateDiffNights,
} from "../planner/planner.schema.js";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function parseUtcDate(value: string): Date | null {
  if (!ISO_DATE_RE.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  if (parsed.toISOString().slice(0, 10) !== value) return null;
  return parsed;
}

export const tripIdParamsSchema = z
  .object({
    tripId: z.string().uuid("tripId must be a valid UUID"),
  })
  .strict();

export const shareTokenParamsSchema = z
  .object({
    shareToken: z
      .string()
      .trim()
      .min(16)
      .max(128)
      .regex(/^[a-zA-Z0-9_-]+$/),
  })
  .strict();

export const tripStopInputSchema = z
  .object({
    sortOrder: z.number().int().min(1).max(30).optional(),
    timeSlot: z.enum(STOP_TIME_SLOTS),
    title: z.string().trim().min(1).max(160),
    notes: z.string().trim().max(600).nullable().optional(),
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
    isAiGenerated: z.boolean().optional(),
  })
  .strict();

export const tripDayInputSchema = z
  .object({
    dayNumber: z.number().int().min(1).max(15),
    stops: z.array(tripStopInputSchema).min(0).max(15),
  })
  .strict();

export const createTripSchema = z
  .object({
    destinationSlug: z.string().trim().min(1).max(100).regex(SLUG_RE),
    title: z.string().trim().min(1).max(120).optional(),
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
    planningMode: z
      .enum(["DESTINATION_FIRST", "BUDGET_FIRST"])
      .default("DESTINATION_FIRST"),
    stayTier: z.enum(STAY_TIERS).optional(),
    transportMode: z.enum(PLANNER_TRANSPORT_MODES).optional(),
    selectedHotelId: z.string().uuid().nullable().optional(),
    selectedTransportId: z.string().uuid().nullable().optional(),
    recommendationReason: z.string().trim().max(400).nullable().optional(),
    days: z.array(tripDayInputSchema).min(1).max(15),
  })
  .strict()
  .superRefine((data, ctx) => {
    const nights = computeDateDiffNights(data.startDate, data.endDate);
    if (nights < 1 || nights > 14) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "Trip duration must be between 1 and 14 nights.",
      });
    }
  });

export type CreateTripInput = z.infer<typeof createTripSchema>;

export const updateTripSchema = z
  .object({
    title: z.string().trim().min(1).max(120).nullable().optional(),
    originCity: z.string().trim().min(2).max(64).optional(),
    startDate: z
      .string()
      .trim()
      .refine(
        (v) => parseUtcDate(v) !== null,
        "startDate must be a valid YYYY-MM-DD date"
      )
      .optional(),
    endDate: z
      .string()
      .trim()
      .refine((v) => parseUtcDate(v) !== null, "endDate must be a valid YYYY-MM-DD date")
      .optional(),
    travelersCount: z.number().int().min(1).max(8).optional(),
    stayTier: z.enum(STAY_TIERS).optional(),
    transportMode: z.enum(PLANNER_TRANSPORT_MODES).optional(),
    selectedHotelId: z.string().uuid().nullable().optional(),
    selectedTransportId: z.string().uuid().nullable().optional(),
    recommendationReason: z.string().trim().max(400).nullable().optional(),
    days: z.array(tripDayInputSchema).min(1).max(15).optional(),
  })
  .strict();

export type UpdateTripInput = z.infer<typeof updateTripSchema>;

export const tripCopilotSuggestSchema = z
  .object({
    instruction: z.string().trim().min(3).max(280),
    stayTier: z.enum(STAY_TIERS).optional(),
    transportMode: z.enum(PLANNER_TRANSPORT_MODES).optional(),
    pace: z.enum(TRIP_PACES).optional(),
  })
  .strict();

export type TripCopilotSuggestInput = z.infer<typeof tripCopilotSuggestSchema>;

export const tripApplySuggestionSchema = z
  .object({
    approve: z.boolean(),
  })
  .strict();

export type TripApplySuggestionInput = z.infer<typeof tripApplySuggestionSchema>;
