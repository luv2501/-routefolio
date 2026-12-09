"use client";

import * as React from "react";
import Link from "next/link";
import { Calendar, Compass, Lock, Users } from "lucide-react";
import { DestinationPhoto } from "@/components/destinations/DestinationPhoto";
import { DayTimelineList } from "@/components/planner/DayTimelineList";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Eyebrow,
  Skeleton,
  buttonClasses,
} from "@/components/ui";
import { formatInrFromPaise } from "@/lib/auth/types";
import { formatNaturalDate, formatNaturalDateRange } from "@/lib/planner-dates";
import { type SharedTripSnapshot, fetchSharedTripBff } from "@/lib/trips-api";

export interface SharedTripClientProps {
  shareToken: string;
}

export function SharedTripClient({ shareToken }: SharedTripClientProps) {
  const [snapshot, setSnapshot] = React.useState<SharedTripSnapshot | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function load() {
      try {
        const res = await fetchSharedTripBff(shareToken, controller.signal);
        if (!active) return;
        setSnapshot(res);
        setError(null);
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : "This shared trip link is invalid or has been revoked."
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [shareToken]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6">
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <EmptyState
          icon={<Lock className="h-5 w-5" />}
          title="Shared trip link is inactive"
          description={
            error ?? "The trip owner revoked this shared link or the preview has expired."
          }
          action={
            <Link
              href="/plan"
              className={buttonClasses({ variant: "primary", size: "md" })}
            >
              Plan your next adventure →
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle bg-muted-surface px-4 py-2.5 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1.5 font-medium text-ink">
          <Lock className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
          <span>{snapshot.privacyNotice}</span>
        </span>
        <Link
          href={`/plan?mode=destination&destination=${snapshot.destination.slug}`}
          className="font-semibold text-brand hover:underline"
        >
          Plan a trip like this →
        </Link>
      </div>

      {/* Hero Snapshot Card */}
      <Card className="overflow-hidden p-0">
        <div className="grid grid-cols-1 sm:grid-cols-5">
          <div className="relative aspect-[4/3] sm:aspect-auto sm:col-span-2 bg-muted-surface">
            <DestinationPhoto
              src={snapshot.destination.imageUrl}
              alt={`${snapshot.destination.name}, ${snapshot.destination.state}`}
              name={snapshot.destination.name}
              state={snapshot.destination.state}
              sizes="(min-width: 768px) 35vw, 100vw"
              priority
            />
          </div>
          <div className="p-6 sm:col-span-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Eyebrow>SHARED TRIP PREVIEW</Eyebrow>
              <Badge variant="sage">Read-Only</Badge>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink">
              {snapshot.title}
            </h1>
            <p className="text-xs font-medium text-terracotta">
              {snapshot.destination.name}, {snapshot.destination.state}
            </p>
            <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                {formatNaturalDateRange(snapshot.startDate, snapshot.endDate)} (
                {snapshot.nights} nights)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                {snapshot.travelersCount} travelers
              </span>
            </div>
            <div className="rounded-md border border-border-subtle bg-muted-surface px-3.5 py-2.5 flex items-baseline justify-between text-xs tabular-nums">
              <span className="text-ink-muted">Est. Stay &amp; Intercity Travel</span>
              <span className="font-bold text-ink">
                {formatInrFromPaise(snapshot.estStayTravelPaise)} (sample estimate)
              </span>
            </div>
          </div>
        </div>
      </Card>

      {/* Day-by-Day Shared Plan */}
      <div className="space-y-5">
        {snapshot.days.map((day) => (
          <Card key={day.dayNumber}>
            <CardHeader className="pb-4 border-b border-border-subtle">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <CardTitle className="text-lg">
                  Day {day.dayNumber} · {snapshot.destination.name}
                </CardTitle>
                <span className="text-xs font-medium text-ink-muted tabular-nums">
                  {formatNaturalDate(day.tripDate)}
                </span>
              </div>
            </CardHeader>
            <CardContent className="pt-5">
              <DayTimelineList dayNumber={day.dayNumber} stops={day.stops} readOnly />
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex justify-center pt-2">
        <Link
          href={`/destinations/${snapshot.destination.slug}`}
          className={buttonClasses({ variant: "outline", size: "md" })}
        >
          <Compass className="h-4 w-4" aria-hidden="true" />
          <span>Explore {snapshot.destination.name} Guide</span>
        </Link>
      </div>
    </div>
  );
}
