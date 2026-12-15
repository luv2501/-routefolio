import { z } from "zod";
import { computeDateDiffNights } from "../planner/planner.schema.js";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const IDEMPOTENCY_KEY_RE = /^[a-zA-Z0-9_.:-]{8,128}$/;

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export const BOOKING_HOLD_MINUTES = 15;
export const SIMULATED_STAY_TAX_RATE = 0.12;
export const SIMULATED_TRANSPORT_TAX_RATE = 0.05;

export const bookingIdParamsSchema = z.object({
  bookingId: z.string().uuid("bookingId must be a valid UUID."),
});

export const idempotencyKeySchema = z
  .string({ error: "Idempotency-Key header is required." })
  .trim()
  .regex(
    IDEMPOTENCY_KEY_RE,
    "Idempotency-Key header must be 8–128 URL-safe characters ([a-zA-Z0-9_.:-])."
  );

// Intentionally omits .strict() so any client-supplied price/total/status fields
// are stripped and ignored rather than trusted.
export const createBookingSchema = z
  .object({
    hotelId: z.string().uuid().optional().nullable(),
    transportId: z.string().uuid().optional().nullable(),
    tripId: z.string().uuid().optional().nullable(),
    leadTravelerName: z
      .string()
      .trim()
      .min(2, "Lead traveler name must be at least 2 characters.")
      .max(80, "Lead traveler name cannot exceed 80 characters."),
    startDate: z
      .string()
      .trim()
      .refine(isValidIsoDate, "startDate must be a valid YYYY-MM-DD date.")
      .optional(),
    endDate: z
      .string()
      .trim()
      .refine(isValidIsoDate, "endDate must be a valid YYYY-MM-DD date.")
      .optional(),
    nights: z.number().int().min(1).max(14).optional(),
    travelersCount: z.number().int().min(1).max(8).default(2),
    rooms: z.number().int().min(1).max(4).optional(),
    roundTrip: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (!data.hotelId && !data.transportId) {
      ctx.addIssue({
        code: "custom",
        path: ["hotelId"],
        message:
          "Select at least a sandbox stay or a sandbox transport option to create a booking.",
      });
    }

    if ((data.startDate && !data.endDate) || (!data.startDate && data.endDate)) {
      ctx.addIssue({
        code: "custom",
        path: [data.startDate ? "endDate" : "startDate"],
        message: "Both startDate and endDate must be provided together.",
      });
      return;
    }

    if (data.startDate && data.endDate) {
      const diffNights = computeDateDiffNights(data.startDate, data.endDate);
      if (diffNights < 1) {
        ctx.addIssue({
          code: "custom",
          path: ["endDate"],
          message: "endDate must be at least 1 day after startDate.",
        });
      } else if (diffNights > 14) {
        ctx.addIssue({
          code: "custom",
          path: ["endDate"],
          message: "Booking duration cannot exceed 14 nights.",
        });
      } else if (data.nights !== undefined && data.nights !== diffNights) {
        ctx.addIssue({
          code: "custom",
          path: ["nights"],
          message: "nights must match the difference between startDate and endDate.",
        });
      }
    }
  });

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const cancelBookingSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(2, "Cancellation reason must be at least 2 characters.")
      .max(200, "Cancellation reason cannot exceed 200 characters.")
      .optional(),
  })
  .strict()
  .optional()
  .default({});

export type CancelBookingInput = z.infer<typeof cancelBookingSchema>;
