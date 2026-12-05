import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const ALLOWED_LICENSE_PREFIXES = [
  "cc0",
  "public domain",
  "cc by 4.0",
  "cc by 3.0",
  "cc by 2.5",
  "cc by 2.0",
  "cc by-sa 4.0",
  "cc by-sa 3.0",
  "cc by-sa 2.5",
  "cc by-sa 2.0",
] as const;

export const DestinationCategorySchema = z.enum([
  "MOUNTAINS",
  "BEACHES",
  "HERITAGE",
  "NATURE",
  "SPIRITUAL",
  "METRO",
]);

export const IndiaRegionSchema = z.enum([
  "NORTH",
  "SOUTH",
  "EAST",
  "WEST",
  "CENTRAL",
  "NORTHEAST",
  "ISLANDS",
]);

export const CuratedSpotSeedSchema = z.object({
  slug: z.string().min(2),
  name: z.string().min(2),
  category: z.string().min(2),
  description: z.string().min(10),
  defaultDurationMins: z.number().int().min(15).max(720),
  lat: z.number().min(6.0).max(38.0),
  lng: z.number().min(68.0).max(98.0),
  sourceUrl: z.string().url().optional(),
});

export const DestinationSeedSchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    name: z.string().min(2),
    state: z.string().min(2),
    region: IndiaRegionSchema,
    category: DestinationCategorySchema,
    secondaryCategories: z.array(DestinationCategorySchema),
    summary: z.string().min(10),
    description: z.string().min(20),
    bestMonths: z.array(z.string().min(3)).min(1),
    idealNightsMin: z.number().int().min(1).max(14),
    idealNightsMax: z.number().int().min(1).max(21),
    nearestHubCity: z.string().min(2),
    budgetLowPaise: z.number().int().positive(),
    budgetMidPaise: z.number().int().positive(),
    budgetComfortPaise: z.number().int().positive(),
    budgetNotes: z
      .string()
      .refine((v) => v.toLowerCase().includes("estimate"), {
        message: "budgetNotes must explicitly state estimate scope",
      }),
    activities: z.array(z.string().min(3)).min(2),
    lat: z.number().min(6.0).max(38.0),
    lng: z.number().min(68.0).max(98.0),
    imageUrl: z.string().url(),
    imageSourcePage: z.string().url(),
    imageAttribution: z.string().min(2),
    imageLicense: z.string().refine(
      (lic) => {
        const norm = lic.trim().toLowerCase();
        return ALLOWED_LICENSE_PREFIXES.some(
          (prefix) => norm === prefix || norm.startsWith(prefix)
        );
      },
      { message: "Destination photo must carry a verified open CC/PD license" }
    ),
    imageLicenseUrl: z.string().url(),
    isFeatured: z.boolean().default(false),
    spots: z.array(CuratedSpotSeedSchema).min(2),
  })
  .refine((d) => d.idealNightsMax >= d.idealNightsMin, {
    message: "idealNightsMax must be >= idealNightsMin",
  })
  .refine(
    (d) =>
      d.budgetLowPaise <= d.budgetMidPaise &&
      d.budgetMidPaise <= d.budgetComfortPaise,
    {
      message: "Budget estimate tiers must be non-decreasing in integer paise",
    }
  );

export type DestinationSeed = z.infer<typeof DestinationSeedSchema>;

export function loadCuratedDestinations(
  destinationsDir = path.join(__dirname, "destinations")
): DestinationSeed[] {
  if (!fs.existsSync(destinationsDir)) {
    throw new Error(`Destinations catalog directory not found: ${destinationsDir}`);
  }

  const shardFiles = fs
    .readdirSync(destinationsDir)
    .filter((f) => f.endsWith(".json"))
    .sort();

  if (shardFiles.length === 0) {
    throw new Error(`No destination shard JSON files found in ${destinationsDir}`);
  }

  const seenSlugs = new Set<string>();
  const allDestinations: DestinationSeed[] = [];

  for (const file of shardFiles) {
    const fullPath = path.join(destinationsDir, file);
    const raw = JSON.parse(fs.readFileSync(fullPath, "utf8")) as unknown;
    const rows = z.array(DestinationSeedSchema).parse(raw);

    for (const row of rows) {
      if (seenSlugs.has(row.slug)) {
        throw new Error(
          `Duplicate destination slug '${row.slug}' detected in ${file}`
        );
      }
      seenSlugs.add(row.slug);

      const spotSlugs = new Set<string>();
      for (const spot of row.spots) {
        if (spotSlugs.has(spot.slug)) {
          throw new Error(
            `Duplicate spot slug '${spot.slug}' in destination '${row.slug}'`
          );
        }
        spotSlugs.add(spot.slug);
      }

      allDestinations.push(row);
    }
  }

  return allDestinations;
}
