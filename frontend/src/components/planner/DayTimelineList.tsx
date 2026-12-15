"use client";

import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  MapPin,
  Navigation,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui";
import type { StopTimeSlot } from "@/lib/planner-api";
import { cn } from "@/lib/utils";

export interface TimelineStopItem {
  sortOrder: number;
  timeSlot: StopTimeSlot | string;
  title: string;
  notes?: string | null;
  lat?: number | null;
  lng?: number | null;
  isAiGenerated?: boolean;
  isUnverified?: boolean;
  curatedSpotSlug?: string | null;
}

export interface DayTimelineListProps {
  dayNumber: number;
  stops: TimelineStopItem[];
  readOnly?: boolean;
  selectedStopIndex?: number | null;
  onSelectStop?: (stopIndex: number) => void;
  onMoveStop?: (dayNumber: number, stopIndex: number, direction: -1 | 1) => void;
  onRemoveStop?: (dayNumber: number, stopIndex: number) => void;
}

function buildGoogleMapsAreaUrl(lat: number, lng: number, name: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}&query_place_id=${encodeURIComponent(name)}`;
}

/**
 * Shared vertical timeline view for day-by-day stops across /plan, /trips/[tripId],
 * and /trips/share/[shareToken].
 */
export function DayTimelineList({
  dayNumber,
  stops,
  readOnly = false,
  selectedStopIndex = null,
  onSelectStop,
  onMoveStop,
  onRemoveStop,
}: DayTimelineListProps) {
  if (stops.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border-subtle bg-muted-surface p-4 text-xs text-ink-muted">
        No stops scheduled for Day {dayNumber} yet. Add a recommended stop below or ask
        for a suggestion.
      </div>
    );
  }

  return (
    <ol className="relative ml-2.5 border-l-2 border-border-subtle pl-6 space-y-4">
      {stops.map((stop, idx) => {
        const isSelected = selectedStopIndex === idx;
        return (
          <li
            key={`${dayNumber}-${stop.sortOrder}-${stop.title}-${idx}`}
            className="relative"
          >
            {/* Timeline node */}
            <span
              aria-hidden="true"
              className={cn(
                "absolute -left-[33px] top-4 flex h-4 w-4 items-center justify-center rounded-full border-2 text-[9px] font-bold tabular-nums transition-colors",
                isSelected
                  ? "border-brand bg-brand text-brand-fg"
                  : "border-brand bg-surface text-brand"
              )}
            >
              {idx + 1}
            </span>

            <div
              className={cn(
                "rounded-lg border p-4 space-y-2 transition-colors",
                isSelected
                  ? "border-brand bg-brand/5 ring-1 ring-brand/30"
                  : "border-border-subtle bg-muted-surface hover:border-border-strong"
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <Badge variant="neutral">{stop.timeSlot}</Badge>
                  <span className="font-display text-sm font-bold text-ink">
                    {stop.title}
                  </span>
                  {stop.curatedSpotSlug ? (
                    <Badge variant="sage">Recommended Stop</Badge>
                  ) : null}
                  {stop.isUnverified ? (
                    <Badge variant="warning">Suggested · Unverified</Badge>
                  ) : stop.isAiGenerated ? (
                    <Badge variant="info">Suggested</Badge>
                  ) : null}
                </div>

                {!readOnly && onMoveStop && onRemoveStop ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveStop(dayNumber, idx, -1)}
                      aria-label={`Move ${stop.title} up`}
                      className="rounded border border-border-subtle bg-surface p-1 text-ink-muted hover:text-ink disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === stops.length - 1}
                      onClick={() => onMoveStop(dayNumber, idx, 1)}
                      aria-label={`Move ${stop.title} down`}
                      className="rounded border border-border-subtle bg-surface p-1 text-ink-muted hover:text-ink disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={stops.length <= 1}
                      onClick={() => onRemoveStop(dayNumber, idx)}
                      aria-label={`Remove ${stop.title}`}
                      className="rounded border border-border-subtle bg-surface p-1 text-ink-muted hover:text-danger disabled:opacity-35 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
              </div>

              {stop.notes ? (
                <p className="text-xs leading-relaxed text-ink-muted">{stop.notes}</p>
              ) : null}

              {stop.isUnverified ? (
                <p className="text-[11px] text-ink-subtle">
                  Beyond verified catalog — confirm timings and location locally before
                  visiting.
                </p>
              ) : null}

              {stop.lat != null && stop.lng != null ? (
                <div className="flex flex-wrap items-center gap-3 pt-0.5">
                  {onSelectStop ? (
                    <button
                      type="button"
                      onClick={() => onSelectStop(idx)}
                      className="rf-focus inline-flex items-center gap-1 rounded text-[11px] font-semibold text-brand hover:underline cursor-pointer"
                    >
                      <Navigation className="h-3 w-3" aria-hidden="true" />
                      <span>{isSelected ? "Focused on map" : "Focus pin"}</span>
                    </button>
                  ) : null}
                  <a
                    href={buildGoogleMapsAreaUrl(stop.lat, stop.lng, stop.title)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted hover:text-ink hover:underline"
                  >
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    <span>Open in Google Maps</span>
                    <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                  </a>
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
