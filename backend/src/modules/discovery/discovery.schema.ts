import { z } from "zod";
import { computeDateDiffNights, STAY_TIERS } from "../planner/planner.schema.js";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SAFE_CODE_OR_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export const TRANSPORT_MODES = ["FLIGHT", "TRAIN", "BUS"] as const;
export type DiscoveryTransportMode = (typeof TRANSPORT_MODES)[number];

export const HOTEL_SORT_OPTIONS = [
  "price_asc",
  "price_desc",
  "tier",
  "name_asc",
] as const;
export type HotelSortOption = (typeof HOTEL_SORT_OPTIONS)[number];

export const TRANSPORT_SORT_OPTIONS = [
  "price_asc",
  "price_desc",
  "duration_asc",
  "departure_asc",
] as const;
export type TransportSortOption = (typeof TRANSPORT_SORT_OPTIONS)[number];

function parseUtcDate(value: string): Date | null {
  if (!ISO_DATE_RE.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  if (parsed.toISOString().slice(0, 10) !== value) return null;
  return parsed;
}

function optionalTrimmedString(maxLen: number) {
  return z.preprocess((val) => {
    if (typeof val !== "string") return undefined;
    const trimmed = val.trim();
    return trimmed === "" ? undefined : trimmed;
  }, z.string().max(maxLen).optional());
}

export const discoveryHotelsQuerySchema = z
  .object({
    q: optionalTrimmedString(80),
    destination: z.preprocess(
      (v) =>
        typeof v === "string" && v.trim() !== "" ? v.trim().toLowerCase() : undefined,
      z.string().regex(SLUG_RE).optional()
    ),
    tier: z.preprocess(
      (v) =>
        typeof v === "string" && v.trim() !== "" ? v.trim().toUpperCase() : undefined,
      z.enum(STAY_TIERS).optional()
    ),
    checkIn: z.preprocess(
      (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined),
      z
        .string()
        .refine((v) => parseUtcDate(v) !== null, "checkIn must be YYYY-MM-DD")
        .optional()
    ),
    checkOut: z.preprocess(
      (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined),
      z
        .string()
        .refine((v) => parseUtcDate(v) !== null, "checkOut must be YYYY-MM-DD")
        .optional()
    ),
    nights: z.coerce.number().int().min(1).max(14).optional(),
    travelers: z.coerce.number().int().min(1).max(8).default(2),
    maxNightlyPaise: z.preprocess(
      (v) => (v === "" || v === undefined ? undefined : v),
      z.coerce.number().int().min(50_000).max(50_000_000).optional()
    ),
    amenities: optionalTrimmedString(240),
    sort: z.enum(HOTEL_SORT_OPTIONS).default("price_asc"),
    page: z.coerce.number().int().min(1).max(100).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(12),
  })
  .superRefine((data, ctx) => {
    if (data.checkIn && data.checkOut) {
      const diff = computeDateDiffNights(data.checkIn, data.checkOut);
      if (diff < 1 || diff > 14) {
        ctx.addIssue({
          code: "custom",
          path: ["checkOut"],
          message: "checkOut must be 1 to 14 nights after checkIn.",
        });
      }
    }
  });

export type DiscoveryHotelsQuery = z.infer<typeof discoveryHotelsQuerySchema>;

export const discoveryTransportsQuerySchema = z.object({
  q: optionalTrimmedString(80),
  destination: z.preprocess(
    (v) =>
      typeof v === "string" && v.trim() !== "" ? v.trim().toLowerCase() : undefined,
    z.string().regex(SLUG_RE).optional()
  ),
  origin: optionalTrimmedString(64),
  mode: z.preprocess(
    (v) =>
      typeof v === "string" && v.trim() !== "" ? v.trim().toUpperCase() : undefined,
    z.enum(TRANSPORT_MODES).optional()
  ),
  departDate: z.preprocess(
    (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined),
    z
      .string()
      .refine((v) => parseUtcDate(v) !== null, "departDate must be YYYY-MM-DD")
      .optional()
  ),
  returnDate: z.preprocess(
    (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined),
    z
      .string()
      .refine((v) => parseUtcDate(v) !== null, "returnDate must be YYYY-MM-DD")
      .optional()
  ),
  roundTrip: z.preprocess(
    (v) => v === true || v === "true" || v === "1",
    z.boolean().default(false)
  ),
  travelers: z.coerce.number().int().min(1).max(8).default(2),
  maxPricePaise: z.preprocess(
    (v) => (v === "" || v === undefined ? undefined : v),
    z.coerce.number().int().min(20_000).max(50_000_000).optional()
  ),
  sort: z.enum(TRANSPORT_SORT_OPTIONS).default("price_asc"),
  page: z.coerce.number().int().min(1).max(100).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
});

export type DiscoveryTransportsQuery = z.infer<typeof discoveryTransportsQuerySchema>;

export const discoveryItemIdParamsSchema = z.object({
  id: z.string().trim().regex(SAFE_CODE_OR_ID_RE, "Invalid listing identifier"),
});

export const discoveryDetailContextQuerySchema = z.object({
  nights: z.coerce.number().int().min(1).max(14).default(3),
  travelers: z.coerce.number().int().min(1).max(8).default(2),
  roundTrip: z.preprocess(
    (v) => v === true || v === "true" || v === "1",
    z.boolean().default(false)
  ),
});

export const discoveryQuoteRequestSchema = z
  .object({
    hotelId: z.string().uuid().optional(),
    transportId: z.string().uuid().optional(),
    nights: z.number().int().min(1).max(14).default(3),
    travelers: z.number().int().min(1).max(8).default(2),
    roundTrip: z.boolean().default(true),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.hotelId && !data.transportId) {
      ctx.addIssue({
        code: "custom",
        path: ["hotelId"],
        message:
          "Select at least one sandbox stay or transport route to calculate a quote.",
      });
    }
  });

export type DiscoveryQuoteRequest = z.infer<typeof discoveryQuoteRequestSchema>;

export const discoveryWeatherQuerySchema = z.object({
  slug: z.string().trim().regex(SLUG_RE, "Invalid destination slug"),
  startDate: z.preprocess(
    (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined),
    z
      .string()
      .refine((v) => parseUtcDate(v) !== null, "startDate must be YYYY-MM-DD")
      .optional()
  ),
  endDate: z.preprocess(
    (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined),
    z
      .string()
      .refine((v) => parseUtcDate(v) !== null, "endDate must be YYYY-MM-DD")
      .optional()
  ),
});

export type DiscoveryWeatherQuery = z.infer<typeof discoveryWeatherQuerySchema>;

export function resolveStayNights(query: {
  checkIn?: string;
  checkOut?: string;
  nights?: number;
}): number {
  if (query.checkIn && query.checkOut) {
    const diff = computeDateDiffNights(query.checkIn, query.checkOut);
    if (diff >= 1 && diff <= 14) return diff;
  }
  return query.nights ?? 3;
}
