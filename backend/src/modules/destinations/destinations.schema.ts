import { z } from "zod";

export const DESTINATION_CATEGORIES = [
  "MOUNTAINS",
  "BEACHES",
  "HERITAGE",
  "NATURE",
  "SPIRITUAL",
  "METRO",
] as const;

export type DestinationCategoryCode = (typeof DESTINATION_CATEGORIES)[number];

export const INDIA_REGIONS = [
  "NORTH",
  "SOUTH",
  "EAST",
  "WEST",
  "CENTRAL",
  "NORTHEAST",
  "ISLANDS",
] as const;

export type IndiaRegionCode = (typeof INDIA_REGIONS)[number];

export const BEST_MONTH_CODES = [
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
] as const;

export type BestMonthCode = (typeof BEST_MONTH_CODES)[number];

export const DESTINATION_SORT_OPTIONS = [
  "featured",
  "budget_asc",
  "budget_desc",
  "name_asc",
] as const;

export type DestinationSortOption = (typeof DESTINATION_SORT_OPTIONS)[number];

function blankOrAllToUndefined(val: unknown): unknown {
  if (val === undefined || val === null) return undefined;
  if (typeof val !== "string") return val;
  const trimmed = val.trim();
  if (trimmed === "" || trimmed.toUpperCase() === "ALL") {
    return undefined;
  }
  return trimmed;
}

function normalizeUpperEnumQuery(val: unknown): unknown {
  const cleaned = blankOrAllToUndefined(val);
  return typeof cleaned === "string" ? cleaned.toUpperCase() : cleaned;
}

function normalizeMonthQuery(val: unknown): unknown {
  const cleaned = blankOrAllToUndefined(val);
  if (typeof cleaned !== "string") return cleaned;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
}

function normalizeOptionalBoolean(val: unknown): unknown {
  if (val === undefined || val === null || val === "") return undefined;
  if (val === true || val === "true") return true;
  if (val === false || val === "false") return false;
  return val;
}

function blankToUndefined(val: unknown): unknown {
  if (val === undefined || val === null) return undefined;
  if (typeof val === "string" && val.trim() === "") return undefined;
  return val;
}

export const listDestinationsQuerySchema = z.object({
  q: z.preprocess(
    blankToUndefined,
    z.string().trim().max(80, "Search query must be 80 characters or fewer.").optional()
  ),
  region: z.preprocess(normalizeUpperEnumQuery, z.enum(INDIA_REGIONS).optional()),
  category: z.preprocess(
    normalizeUpperEnumQuery,
    z.enum(DESTINATION_CATEGORIES).optional()
  ),
  month: z.preprocess(normalizeMonthQuery, z.enum(BEST_MONTH_CODES).optional()),
  maxBudgetPaise: z.preprocess(
    blankToUndefined,
    z.coerce
      .number()
      .int("Budget ceiling must be an integer amount in paise.")
      .min(100_000, "Budget ceiling must be at least ₹1,000 (100000 paise).")
      .max(100_000_000, "Budget ceiling exceeds allowed catalog range.")
      .optional()
  ),
  featuredOnly: z.preprocess(normalizeOptionalBoolean, z.boolean().optional()),
  sort: z.preprocess(
    blankToUndefined,
    z.enum(DESTINATION_SORT_OPTIONS).default("featured")
  ),
  page: z.preprocess(
    blankToUndefined,
    z.coerce.number().int().min(1).max(100).default(1)
  ),
  pageSize: z.preprocess(
    blankToUndefined,
    z.coerce.number().int().min(1).max(100).default(12)
  ),
});

export type ListDestinationsQuery = z.infer<typeof listDestinationsQuerySchema>;

export const destinationSlugParamsSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(
      /^[a-z0-9-]+$/,
      "Destination slug may only contain lowercase letters, numbers, and hyphens."
    ),
});
