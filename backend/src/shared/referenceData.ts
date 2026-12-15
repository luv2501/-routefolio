import fs from "node:fs";
import path from "node:path";

export interface OurAirportsMetadata {
  iata: string;
  ident: string;
  name: string;
  municipality: string;
  type: string;
  lat: number;
  lng: number;
  elevationFt: number | null;
  wikipediaLink: string | null;
}

export interface OsmHotelReference {
  osmId: string;
  name: string;
  category: string;
  locality: string;
  lat: number;
  lng: number;
  amenities: string[];
  osmUrl: string;
  isSimulatedBooking: false;
  source: "OpenStreetMap";
  license: "ODbL (© OpenStreetMap contributors)";
  licenseUrl: "https://www.openstreetmap.org/copyright";
}

interface OurAirportsDataset {
  source?: string;
  sourceUrl?: string;
  verifiedDate?: string;
  count?: number;
  airportsByIata?: Record<string, OurAirportsMetadata>;
}

interface OsmHotelDataset {
  source?: string;
  license?: string;
  licenseUrl?: string;
  verifiedDate?: string;
  destinationsCovered?: number;
  totalReferences?: number;
  hotelsBySlug?: Record<
    string,
    Array<
      Omit<OsmHotelReference, "isSimulatedBooking" | "source" | "license" | "licenseUrl">
    >
  >;
}

let cachedAirports: OurAirportsDataset | null = null;
let cachedOsmHotels: OsmHotelDataset | null = null;

function readDataJsonFile<T>(filename: string): T | null {
  const candidates = [
    path.resolve(process.cwd(), "prisma", "data", filename),
    path.resolve(process.cwd(), "backend", "prisma", "data", filename),
  ];

  for (const filePath of candidates) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const raw = fs.readFileSync(filePath, "utf8");
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
  return null;
}

function getAirportsDataset(): OurAirportsDataset {
  if (!cachedAirports) {
    cachedAirports = readDataJsonFile<OurAirportsDataset>("ourairports-india.json") ?? {
      airportsByIata: {},
    };
  }
  return cachedAirports;
}

function getOsmHotelsDataset(): OsmHotelDataset {
  if (!cachedOsmHotels) {
    cachedOsmHotels = readDataJsonFile<OsmHotelDataset>("osm-hotel-references.json") ?? {
      hotelsBySlug: {},
    };
  }
  return cachedOsmHotels;
}

/**
 * Looks up verified Indian IATA airport metadata sourced from OurAirports (CC0).
 */
export function resolveAirportByIata(
  iataCode: string | null | undefined
): OurAirportsMetadata | null {
  if (!iataCode) return null;
  const normalized = iataCode.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(normalized)) return null;
  return getAirportsDataset().airportsByIata?.[normalized] ?? null;
}

/**
 * Returns cached real-world OpenStreetMap hotel/guesthouse references for a destination.
 * These records never contain fabricated prices, ratings, reviews, or booking availability.
 */
export function getOsmHotelReferencesForSlug(slug: string): OsmHotelReference[] {
  if (!slug) return [];
  const rawList = getOsmHotelsDataset().hotelsBySlug?.[slug.trim().toLowerCase()] ?? [];
  return rawList.map((entry) => ({
    ...entry,
    isSimulatedBooking: false as const,
    source: "OpenStreetMap" as const,
    license: "ODbL (© OpenStreetMap contributors)" as const,
    licenseUrl: "https://www.openstreetmap.org/copyright" as const,
  }));
}

/**
 * Clears in-process dataset caches (used in unit tests after writing temporary fixtures).
 */
export function resetReferenceDatasetCache(): void {
  cachedAirports = null;
  cachedOsmHotels = null;
}
