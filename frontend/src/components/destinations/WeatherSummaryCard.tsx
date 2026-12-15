"use client";

import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  Sun,
  Wind,
} from "lucide-react";
import React from "react";
import { Card, CardContent, CardHeader, CardTitle, Badge } from "@/components/ui";
import {
  fetchDestinationWeatherBff,
  type DestinationWeather,
  type WeatherConditionCategory,
} from "@/lib/discovery-api";

function renderWeatherIcon(category: WeatherConditionCategory, className = "h-4 w-4") {
  switch (category) {
    case "clear":
      return <Sun className={className} aria-hidden="true" />;
    case "partly_cloudy":
      return <CloudSun className={className} aria-hidden="true" />;
    case "cloudy":
      return <Cloud className={className} aria-hidden="true" />;
    case "fog":
      return <CloudFog className={className} aria-hidden="true" />;
    case "drizzle":
      return <CloudDrizzle className={className} aria-hidden="true" />;
    case "rain":
      return <CloudRain className={className} aria-hidden="true" />;
    case "storm":
      return <CloudLightning className={className} aria-hidden="true" />;
    case "snow":
      return <CloudSnow className={className} aria-hidden="true" />;
  }
}

function formatShortDay(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export interface WeatherSummaryCardProps {
  slug: string;
  destinationName: string;
  startDate?: string;
  endDate?: string;
  compact?: boolean;
}

export function WeatherSummaryCard({
  slug,
  destinationName,
  startDate,
  endDate,
  compact = false,
}: WeatherSummaryCardProps) {
  const [weather, setWeather] = React.useState<DestinationWeather | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    const controller = new AbortController();
    let active = true;

    fetchDestinationWeatherBff(slug, { startDate, endDate }, controller.signal)
      .then((res) => {
        if (active) setWeather(res);
      })
      .catch(() => {
        if (active) setWeather(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [slug, startDate, endDate]);

  if (loading) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Weather Forecast · {destinationName}</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-ink-muted">
          Checking live weather conditions…
        </CardContent>
      </Card>
    );
  }

  if (!weather || weather.status === "unavailable") {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Weather &amp; Seasonality</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-ink-muted">
          {weather?.requestedRange.note ??
            "Live forecast is temporarily unavailable. Check the seasonal best months above."}
        </CardContent>
      </Card>
    );
  }

  const tripDays =
    startDate && endDate
      ? weather.daily.filter((d) => d.date >= startDate && d.date <= endDate).slice(0, 5)
      : weather.daily.slice(0, compact ? 4 : 5);

  const visibleDays = tripDays.length > 0 ? tripDays : weather.daily.slice(0, 4);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm sm:text-base">
            Weather Outlook · {destinationName}
          </CardTitle>
          <Badge variant="sage">16-day forecast</Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 text-xs">
        {weather.current ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle bg-muted-surface px-3 py-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-brand border border-border-subtle">
                {renderWeatherIcon(weather.current.category, "h-5 w-5")}
              </div>
              <div>
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-lg font-bold text-ink tabular-nums">
                    {weather.current.tempC}°C
                  </span>
                  <span className="font-medium text-ink">
                    {weather.current.conditionLabel}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-muted tabular-nums">
                  {weather.current.humidityPct !== null ? (
                    <span className="inline-flex items-center gap-1">
                      <Droplets className="h-3 w-3" aria-hidden="true" />
                      {weather.current.humidityPct}% humidity
                    </span>
                  ) : null}
                  {weather.current.windKmh !== null ? (
                    <span className="inline-flex items-center gap-1">
                      <Wind className="h-3 w-3" aria-hidden="true" />
                      {weather.current.windKmh} km/h
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {visibleDays.length > 0 ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {visibleDays.slice(0, 4).map((day) => (
              <div
                key={day.date}
                className="rounded-md border border-border-subtle bg-surface px-2.5 py-2 space-y-1"
              >
                <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-ink-muted">
                  <span>{formatShortDay(day.date)}</span>
                  <span className="text-brand">
                    {renderWeatherIcon(day.category, "h-3.5 w-3.5")}
                  </span>
                </div>
                <div className="font-semibold text-ink tabular-nums">
                  {day.maxTempC}° / {day.minTempC}°C
                </div>
                <div className="text-[10px] text-ink-muted truncate">
                  {day.rainProbPct !== null
                    ? `${day.rainProbPct}% rain chance`
                    : day.conditionLabel}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {weather.requestedRange.note ? (
          <p className="text-[11px] leading-relaxed text-ink-muted">
            {weather.requestedRange.note}
          </p>
        ) : null}

        <div className="text-[10px] text-ink-subtle">
          <a
            href={weather.attributionUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline"
          >
            {weather.attribution}
          </a>
        </div>
      </CardContent>
    </Card>
  );
}
