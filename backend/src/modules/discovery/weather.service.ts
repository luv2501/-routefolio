import { z } from "zod";
import { env } from "../../config/env.js";
import { logger } from "../../shared/logger.js";
import { incrementRateLimitCounter } from "../../shared/stateStore.js";
import {
  createDefaultPlannerCacheStore,
  type PlannerCacheStore,
} from "../planner/aiQuotaAndCache.js";

const OPEN_METEO_ENDPOINT = "https://api.open-meteo.com/v1/forecast";
const WEATHER_CACHE_TTL_SECONDS = 7200; // 2 hours
const WEATHER_TIMEOUT_MS = 4500;
const WEATHER_GLOBAL_RPM_LIMIT = 120; // Well under Open-Meteo non-commercial 600/min limit
const WEATHER_GLOBAL_DAILY_LIMIT = 8000;
const inFlightWeatherRequests = new Map<string, Promise<DestinationWeatherDto>>();

export type WeatherConditionCategory =
  "clear" | "partly_cloudy" | "cloudy" | "fog" | "drizzle" | "rain" | "storm" | "snow";

export interface WeatherDailyForecastDto {
  date: string;
  minTempC: number;
  maxTempC: number;
  rainProbPct: number | null;
  weatherCode: number;
  conditionLabel: string;
  category: WeatherConditionCategory;
}

export interface DestinationWeatherDto {
  status: "ok" | "unavailable";
  destinationSlug: string;
  destinationName: string;
  provider: "Open-Meteo";
  attribution: string;
  attributionUrl: string;
  forecastWindowDays: number;
  current: {
    tempC: number;
    humidityPct: number | null;
    windKmh: number | null;
    weatherCode: number;
    conditionLabel: string;
    category: WeatherConditionCategory;
    observedAt: string;
  } | null;
  daily: WeatherDailyForecastDto[];
  requestedRange: {
    startDate: string | null;
    endDate: string | null;
    datesWithinForecastWindow: number;
    hasDatesOutsideForecastWindow: boolean;
    note: string | null;
  };
  cached: boolean;
}

const openMeteoResponseSchema = z.object({
  current: z
    .object({
      time: z.string(),
      temperature_2m: z.number(),
      relative_humidity_2m: z.number().nullable().optional(),
      weather_code: z.number().int(),
      wind_speed_10m: z.number().nullable().optional(),
    })
    .optional(),
  daily: z
    .object({
      time: z.array(z.string()),
      weather_code: z.array(z.number().int().nullable()),
      temperature_2m_max: z.array(z.number().nullable()),
      temperature_2m_min: z.array(z.number().nullable()),
      precipitation_probability_max: z.array(z.number().nullable()).optional(),
    })
    .optional(),
});

/**
 * Maps standard WMO weather interpretation codes from Open-Meteo to concise labels.
 */
export function describeWmoWeatherCode(code: number): {
  label: string;
  category: WeatherConditionCategory;
} {
  if (code === 0) return { label: "Clear sky", category: "clear" };
  if (code === 1 || code === 2)
    return { label: "Partly cloudy", category: "partly_cloudy" };
  if (code === 3) return { label: "Overcast", category: "cloudy" };
  if (code === 45 || code === 48) return { label: "Fog or mist", category: "fog" };
  if (code >= 51 && code <= 57) return { label: "Light drizzle", category: "drizzle" };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: "Rain showers", category: "rain" };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { label: "Snowfall", category: "snow" };
  }
  if (code >= 95 && code <= 99) return { label: "Thunderstorm", category: "storm" };
  return { label: "Variable conditions", category: "partly_cloudy" };
}

function buildRangeAssessment(
  daily: WeatherDailyForecastDto[],
  startDate?: string | null,
  endDate?: string | null
): DestinationWeatherDto["requestedRange"] {
  if (!startDate && !endDate) {
    return {
      startDate: null,
      endDate: null,
      datesWithinForecastWindow: daily.length,
      hasDatesOutsideForecastWindow: false,
      note: null,
    };
  }

  const availableDates = new Set(daily.map((d) => d.date));
  const minAvail = daily[0]?.date ?? null;
  const maxAvail = daily[daily.length - 1]?.date ?? null;

  let covered = 0;
  let outside = false;

  if (startDate && endDate && startDate <= endDate) {
    const cursor = new Date(`${startDate}T00:00:00.000Z`);
    const end = new Date(`${endDate}T00:00:00.000Z`);
    let guard = 0;
    while (cursor <= end && guard < 31) {
      const iso = cursor.toISOString().slice(0, 10);
      if (availableDates.has(iso)) {
        covered += 1;
      } else if (maxAvail && iso > maxAvail) {
        outside = true;
      } else if (minAvail && iso < minAvail) {
        outside = true;
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      guard += 1;
    }
  } else if (startDate) {
    if (availableDates.has(startDate)) {
      covered = 1;
    } else {
      outside = true;
    }
  }

  const note = outside
    ? "Live forecasts cover up to 16 days ahead. Dates beyond the forecast window rely on seasonal planning guidance rather than live forecasts."
    : covered > 0
      ? `Showing live Open-Meteo forecast for ${covered} trip day${covered === 1 ? "" : "s"} within the 16-day window.`
      : null;

  return {
    startDate: startDate ?? null,
    endDate: endDate ?? null,
    datesWithinForecastWindow: covered,
    hasDatesOutsideForecastWindow: outside,
    note,
  };
}

function buildUnavailableWeather(params: {
  slug: string;
  name: string;
  startDate?: string | null;
  endDate?: string | null;
}): DestinationWeatherDto {
  return {
    status: "unavailable",
    destinationSlug: params.slug,
    destinationName: params.name,
    provider: "Open-Meteo",
    attribution:
      "Weather data by Open-Meteo.com (CC BY 4.0) using national weather models",
    attributionUrl: "https://open-meteo.com/",
    forecastWindowDays: 16,
    current: null,
    daily: [],
    requestedRange: {
      startDate: params.startDate ?? null,
      endDate: params.endDate ?? null,
      datesWithinForecastWindow: 0,
      hasDatesOutsideForecastWindow: false,
      note: "Live weather forecast is temporarily unavailable; check seasonal best months below.",
    },
    cached: false,
  };
}

/**
 * Fetches live current weather and up to 16-day forecasts from Open-Meteo (CC BY 4.0, keyless
 * non-commercial) with PostgreSQL caching, request timeouts, rate limiting, and Zod validation.
 */
export async function getDestinationWeather(params: {
  slug: string;
  name: string;
  lat: number;
  lng: number;
  startDate?: string | null;
  endDate?: string | null;
  fetchFn?: typeof fetch;
  cacheStore?: PlannerCacheStore;
}): Promise<DestinationWeatherDto> {
  if (!env.openMeteoEnabled && !params.fetchFn) {
    return buildUnavailableWeather(params);
  }

  const cache = params.cacheStore ?? createDefaultPlannerCacheStore();
  const cacheKey = `weather:v1:${params.slug}:${params.lat.toFixed(2)}:${params.lng.toFixed(2)}`;

  try {
    const cachedRaw = await cache.get(cacheKey);
    if (cachedRaw && typeof cachedRaw === "object") {
      const cachedDto = cachedRaw as DestinationWeatherDto;
      if (cachedDto.status === "ok" && Array.isArray(cachedDto.daily)) {
        return {
          ...cachedDto,
          requestedRange: buildRangeAssessment(
            cachedDto.daily,
            params.startDate,
            params.endDate
          ),
          cached: true,
        };
      }
    }
  } catch (err) {
    logger.warn("Weather cache lookup failed, continuing to upstream fetch", {
      slug: params.slug,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  const existingInFlight = inFlightWeatherRequests.get(cacheKey);
  if (existingInFlight && !params.fetchFn) {
    const shared = await existingInFlight;
    return {
      ...shared,
      requestedRange: buildRangeAssessment(
        shared.daily,
        params.startDate,
        params.endDate
      ),
    };
  }

  const fetchPromise = (async (): Promise<DestinationWeatherDto> => {
    try {
      const [rpmRl, dayRl] = await Promise.all([
        incrementRateLimitCounter("openmeteo:global:rpm", 60),
        incrementRateLimitCounter("openmeteo:global:day", 86400),
      ]);
      if (
        rpmRl.count > WEATHER_GLOBAL_RPM_LIMIT ||
        dayRl.count > WEATHER_GLOBAL_DAILY_LIMIT
      ) {
        return buildUnavailableWeather(params);
      }

      const url = new URL(OPEN_METEO_ENDPOINT);
      url.searchParams.set("latitude", params.lat.toFixed(4));
      url.searchParams.set("longitude", params.lng.toFixed(4));
      url.searchParams.set(
        "current",
        "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m"
      );
      url.searchParams.set(
        "daily",
        "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max"
      );
      url.searchParams.set("timezone", "Asia/Kolkata");
      url.searchParams.set("forecast_days", "16");

      const doFetch = params.fetchFn ?? fetch;
      const response = await doFetch(url.toString(), {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
      });

      if (!response.ok) {
        return buildUnavailableWeather(params);
      }

      const parsed = openMeteoResponseSchema.safeParse(await response.json());
      if (!parsed.success) {
        return buildUnavailableWeather(params);
      }

      const data = parsed.data;
      const daily: WeatherDailyForecastDto[] = [];

      if (data.daily) {
        for (let i = 0; i < data.daily.time.length; i += 1) {
          const date = data.daily.time[i];
          const minT = data.daily.temperature_2m_min[i];
          const maxT = data.daily.temperature_2m_max[i];
          const code = data.daily.weather_code[i] ?? 0;
          const rainProb = data.daily.precipitation_probability_max?.[i] ?? null;

          if (
            !date ||
            minT === null ||
            minT === undefined ||
            maxT === null ||
            maxT === undefined
          ) {
            continue;
          }
          const desc = describeWmoWeatherCode(code);
          daily.push({
            date,
            minTempC: Math.round(minT),
            maxTempC: Math.round(maxT),
            rainProbPct:
              rainProb !== null && rainProb !== undefined ? Math.round(rainProb) : null,
            weatherCode: code,
            conditionLabel: desc.label,
            category: desc.category,
          });
        }
      }

      let current: DestinationWeatherDto["current"] = null;
      if (data.current) {
        const desc = describeWmoWeatherCode(data.current.weather_code);
        current = {
          tempC: Math.round(data.current.temperature_2m),
          humidityPct:
            typeof data.current.relative_humidity_2m === "number"
              ? Math.round(data.current.relative_humidity_2m)
              : null,
          windKmh:
            typeof data.current.wind_speed_10m === "number"
              ? Math.round(data.current.wind_speed_10m)
              : null,
          weatherCode: data.current.weather_code,
          conditionLabel: desc.label,
          category: desc.category,
          observedAt: data.current.time,
        };
      }

      const result: DestinationWeatherDto = {
        status: "ok",
        destinationSlug: params.slug,
        destinationName: params.name,
        provider: "Open-Meteo",
        attribution:
          "Weather data by Open-Meteo.com (CC BY 4.0) using national weather models",
        attributionUrl: "https://open-meteo.com/",
        forecastWindowDays: 16,
        current,
        daily,
        requestedRange: buildRangeAssessment(daily, params.startDate, params.endDate),
        cached: false,
      };

      try {
        await cache.set(cacheKey, result, WEATHER_CACHE_TTL_SECONDS);
      } catch (err) {
        logger.warn("Weather cache save skipped", {
          slug: params.slug,
          error: err instanceof Error ? err.message : String(err),
        });
      }

      return result;
    } catch (err) {
      logger.warn("Open-Meteo forecast fallback triggered", {
        slug: params.slug,
        error: err instanceof Error ? err.message : String(err),
      });
      return buildUnavailableWeather(params);
    } finally {
      inFlightWeatherRequests.delete(cacheKey);
    }
  })();

  if (!params.fetchFn) {
    inFlightWeatherRequests.set(cacheKey, fetchPromise);
  }
  return fetchPromise;
}
