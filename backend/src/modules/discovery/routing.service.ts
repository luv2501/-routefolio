import crypto from "node:crypto";
import { z } from "zod";
import { env } from "../../config/env.js";
import { logger } from "../../shared/logger.js";
import { incrementRateLimitCounter } from "../../shared/stateStore.js";
import {
  createDefaultPlannerCacheStore,
  type PlannerCacheStore,
} from "../planner/aiQuotaAndCache.js";

const OSRM_PUBLIC_DRIVING_ENDPOINT = "https://router.project-osrm.org/route/v1/driving";
const OSRM_CACHE_TTL_SECONDS = 86400; // 24 hours
const OSRM_TIMEOUT_MS = 3500;
const OSRM_GLOBAL_RPM_LIMIT = 40; // Conservative safety limit under <= 1 req/sec policy
const OSRM_GLOBAL_DAILY_LIMIT = 2500;
const OSRM_MIN_INTERVAL_MS = 1100;
const inFlightRouteRequests = new Map<string, Promise<RoadRouteGeometryDto>>();

/**
 * Island / sea-separated destination slugs where mainland OSRM road driving is invalid
 * or requires ferry/flight connections instead of continuous road geometry.
 */
const ISLAND_OR_NON_ROAD_SLUGS = new Set([
  "havelock-island",
  "neil-island",
  "port-blair",
  "baratang",
  "ross-and-smith-islands",
  "agatti",
  "bangaram",
  "minicoy",
  "kavaratti",
  "kalpeni",
  "kadmat",
  "lakshadweep",
]);

let lastOsrmFetchTimestampMs = 0;

export const routeGeometryRequestSchema = z
  .object({
    destinationSlug: z.string().trim().min(1).max(120).optional(),
    mode: z.enum(["ROAD", "CAR", "BUS", "WALK"]).default("ROAD"),
    waypoints: z
      .array(
        z.object({
          lat: z.number().min(6).max(38),
          lng: z.number().min(68).max(98),
          label: z.string().trim().max(120).optional(),
        })
      )
      .min(2)
      .max(8),
  })
  .strict();

export type RouteGeometryRequest = z.infer<typeof routeGeometryRequestSchema>;

export interface RoadRouteGeometryDto {
  status: "ok" | "fallback";
  routeType: "osrm_road" | "illustrative_sequence";
  provider: "OSRM (OpenStreetMap)";
  distanceKm: number | null;
  durationMins: number | null;
  isTrafficAware: false;
  coordinates: Array<[number, number]>;
  attribution: string;
  note: string;
  cached: boolean;
}

const osrmUpstreamSchema = z.object({
  code: z.string(),
  routes: z
    .array(
      z.object({
        distance: z.number().nonnegative(),
        duration: z.number().nonnegative(),
        geometry: z.object({
          type: z.literal("LineString"),
          coordinates: z.array(z.tuple([z.number(), z.number()])).min(2),
        }),
      })
    )
    .optional(),
});

function formatHumanDuration(durationMins: number): string {
  const hrs = Math.floor(durationMins / 60);
  const mins = durationMins % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return `${hrs} hr`;
  return `${hrs} hr ${mins} min`;
}

function buildIllustrativeFallback(
  waypoints: RouteGeometryRequest["waypoints"],
  note: string
): RoadRouteGeometryDto {
  return {
    status: "fallback",
    routeType: "illustrative_sequence",
    provider: "OSRM (OpenStreetMap)",
    distanceKm: null,
    durationMins: null,
    isTrafficAware: false,
    coordinates: waypoints.map((wp) => [wp.lng, wp.lat] as [number, number]),
    attribution: "Map data © OpenStreetMap contributors",
    note,
    cached: false,
  };
}

function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const q =
    sinDLat * sinDLat + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * sinDLng * sinDLng;
  return 2 * r * Math.atan2(Math.sqrt(q), Math.sqrt(1 - q));
}

function buildRouteCacheKey(waypoints: RouteGeometryRequest["waypoints"]): string {
  const normalized = waypoints
    .map((wp) => `${wp.lng.toFixed(4)},${wp.lat.toFixed(4)}`)
    .join(";");
  const digest = crypto
    .createHash("sha256")
    .update(normalized)
    .digest("hex")
    .slice(0, 24);
  return `osrm:v1:driving:${digest}`;
}

/**
 * Resolves real road route geometry, distance, and estimated non-traffic driving duration via
 * the OSRM public endpoint, backed by a 24-hour PostgreSQL cache, 1 req/sec throttle, and
 * clean illustrative sequence fallback for islands or unavailable routes.
 */
export async function getRoadRouteGeometry(
  input: RouteGeometryRequest,
  options?: {
    fetchFn?: typeof fetch;
    cacheStore?: PlannerCacheStore;
    skipThrottle?: boolean;
  }
): Promise<RoadRouteGeometryDto> {
  const parsedInput = routeGeometryRequestSchema.parse(input);
  const slug = parsedInput.destinationSlug?.toLowerCase();

  if (slug && ISLAND_OR_NON_ROAD_SLUGS.has(slug)) {
    return buildIllustrativeFallback(
      parsedInput.waypoints,
      "Illustrative pin order (island or ferry-connected destination; continuous mainland road routing unavailable)."
    );
  }

  for (let i = 0; i < parsedInput.waypoints.length - 1; i += 1) {
    const a = parsedInput.waypoints[i];
    const b = parsedInput.waypoints[i + 1];
    if (!a || !b) continue;
    if (haversineKm(a.lat, a.lng, b.lat, b.lng) > 2200) {
      return buildIllustrativeFallback(
        parsedInput.waypoints,
        "Illustrative pin order (long cross-country leg exceeds road transfer threshold)."
      );
    }
  }

  if (!env.routingOsrmEnabled && !options?.fetchFn) {
    return buildIllustrativeFallback(
      parsedInput.waypoints,
      "Illustrative pin order (live road routing disabled)."
    );
  }

  const cache = options?.cacheStore ?? createDefaultPlannerCacheStore();
  const cacheKey = buildRouteCacheKey(parsedInput.waypoints);

  try {
    const cachedRaw = await cache.get(cacheKey);
    if (cachedRaw && typeof cachedRaw === "object") {
      const cachedDto = cachedRaw as RoadRouteGeometryDto;
      if (cachedDto.status === "ok" && Array.isArray(cachedDto.coordinates)) {
        return {
          ...cachedDto,
          cached: true,
        };
      }
    }
  } catch (err) {
    logger.warn("OSRM route cache lookup failed", {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  const existingInFlight = inFlightRouteRequests.get(cacheKey);
  if (existingInFlight && !options?.fetchFn) {
    return existingInFlight;
  }

  const fetchPromise = (async (): Promise<RoadRouteGeometryDto> => {
    try {
      const [rpmRl, dayRl] = await Promise.all([
        incrementRateLimitCounter("osrm:global:rpm", 60),
        incrementRateLimitCounter("osrm:global:day", 86400),
      ]);
      if (rpmRl.count > OSRM_GLOBAL_RPM_LIMIT || dayRl.count > OSRM_GLOBAL_DAILY_LIMIT) {
        return buildIllustrativeFallback(
          parsedInput.waypoints,
          "Illustrative pin order (temporary road routing limit reached)."
        );
      }

      if (!options?.skipThrottle && !options?.fetchFn) {
        const waitMs = OSRM_MIN_INTERVAL_MS - (Date.now() - lastOsrmFetchTimestampMs);
        if (waitMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, waitMs));
        }
        lastOsrmFetchTimestampMs = Date.now();
      }

      const coordPath = parsedInput.waypoints
        .map((wp) => `${wp.lng.toFixed(5)},${wp.lat.toFixed(5)}`)
        .join(";");
      const url = `${OSRM_PUBLIC_DRIVING_ENDPOINT}/${coordPath}?overview=simplified&geometries=geojson`;

      const doFetch = options?.fetchFn ?? fetch;
      const response = await doFetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent":
            "RoutefolioTravelPlanner/1.0 (non-commercial educational reference)",
        },
        signal: AbortSignal.timeout(OSRM_TIMEOUT_MS),
      });

      if (!response.ok) {
        return buildIllustrativeFallback(
          parsedInput.waypoints,
          "Illustrative pin order (road routing service unavailable)."
        );
      }

      const parsedBody = osrmUpstreamSchema.safeParse(await response.json());
      const topRoute = parsedBody.success ? parsedBody.data.routes?.[0] : undefined;
      if (!parsedBody.success || parsedBody.data.code !== "Ok" || !topRoute) {
        return buildIllustrativeFallback(
          parsedInput.waypoints,
          "Illustrative pin order (no continuous road path found between waypoints)."
        );
      }

      const distanceKm = Math.max(0.2, Math.round((topRoute.distance / 1000) * 10) / 10);
      const durationMins = Math.max(1, Math.round(topRoute.duration / 60));

      const result: RoadRouteGeometryDto = {
        status: "ok",
        routeType: "osrm_road",
        provider: "OSRM (OpenStreetMap)",
        distanceKm,
        durationMins,
        isTrafficAware: false,
        coordinates: topRoute.geometry.coordinates,
        attribution: "Road geometry © OpenStreetMap contributors · Routing via OSRM",
        note: `Estimated road route (~${distanceKm} km · ${formatHumanDuration(durationMins)}, excludes live traffic)`,
        cached: false,
      };

      try {
        await cache.set(cacheKey, result, OSRM_CACHE_TTL_SECONDS);
      } catch (err) {
        logger.warn("OSRM route cache save skipped", {
          error: err instanceof Error ? err.message : String(err),
        });
      }

      return result;
    } catch (err) {
      logger.warn("OSRM routing fallback triggered", {
        error: err instanceof Error ? err.message : String(err),
      });
      return buildIllustrativeFallback(
        parsedInput.waypoints,
        "Illustrative pin order (road routing temporarily unavailable)."
      );
    } finally {
      inFlightRouteRequests.delete(cacheKey);
    }
  })();

  if (!options?.fetchFn) {
    inFlightRouteRequests.set(cacheKey, fetchPromise);
  }
  return fetchPromise;
}
