"use client";

import Link from "next/link";
import { Heart } from "lucide-react";
import { Card, Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui";
import { formatInrFromPaise } from "@/lib/auth/types";
import {
  formatBestMonthsCompact,
  formatCategoryLabel,
  type DestinationListItem,
} from "@/lib/destinations-api";
import { cn } from "@/lib/utils";
import { DestinationPhoto } from "./DestinationPhoto";

export interface DestinationCardProps {
  dest: DestinationListItem;
  isSaved: boolean;
  isSynced?: boolean;
  onToggleSave: (slug: string) => void;
}

/** Shared equal-height 4:3 destination card reused across /destinations, /destinations/[slug], and /saved. */
export function DestinationCard({
  dest,
  isSaved,
  isSynced = false,
  onToggleSave,
}: DestinationCardProps) {
  return (
    <article className="min-w-0 flex">
      <Card
        variant="interactive"
        className="group flex h-full w-full flex-col overflow-hidden"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted-surface">
          <Link
            href={`/destinations/${dest.slug}`}
            aria-label={`Explore ${dest.name}, ${dest.state}`}
            className="rf-focus block relative h-full w-full"
          >
            <DestinationPhoto
              src={dest.imageUrl}
              alt={`${dest.name}, ${dest.state}`}
              name={dest.name}
              state={dest.state}
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className="transition-transform duration-300 ease-out group-hover:scale-[1.025]"
            />
          </Link>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => onToggleSave(dest.slug)}
                aria-pressed={isSaved}
                aria-label={
                  isSaved
                    ? `Remove ${dest.name} from local preview shortlist`
                    : `Add ${dest.name} to local preview shortlist`
                }
                className="rf-focus absolute right-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border border-border-subtle bg-surface text-ink transition-colors hover:border-border-strong cursor-pointer"
              >
                <Heart
                  className={cn(
                    "h-4 w-4 transition-colors",
                    isSaved ? "fill-terracotta text-terracotta" : "text-ink"
                  )}
                  aria-hidden="true"
                />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {isSynced
                ? isSaved
                  ? "Remove from Saved Places"
                  : "Save to your account wishlist"
                : isSaved
                  ? "In local preview shortlist — sign in to sync in Saved Places"
                  : "Add to local preview shortlist (browser-only until sign in)"}
            </TooltipContent>
          </Tooltip>
        </div>

        <div className="flex flex-1 flex-col justify-between space-y-3 p-5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-terracotta truncate">
                {formatCategoryLabel(dest.category)} ·{" "}
                {formatBestMonthsCompact(dest.bestMonths)}
              </span>
              <span className="font-medium text-ink-muted truncate text-right max-w-[46%]">
                {dest.state}
              </span>
            </div>

            <h3 className="font-display text-lg font-bold tracking-tight text-ink">
              <Link
                href={`/destinations/${dest.slug}`}
                className="rf-focus rounded hover:text-brand transition-colors"
              >
                {dest.name}
              </Link>
            </h3>

            <p className="text-xs leading-relaxed text-ink-muted line-clamp-2">
              {dest.summary}
            </p>
          </div>

          <div className="flex items-end justify-between gap-3 border-t border-border-subtle pt-3 text-xs">
            <div className="space-y-0.5 min-w-0">
              <div className="font-semibold text-ink tabular-nums">
                From {formatInrFromPaise(dest.budgetLowPaise)}{" "}
                <span className="font-normal text-ink-muted">
                  · Est. stay &amp; travel
                </span>
              </div>
              <div className="text-[11px] text-ink-muted tabular-nums">
                Sample estimate · {dest.idealNightsMin}–{dest.idealNightsMax} nights · 2
                adults
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <Link
                href={`/destinations/${dest.slug}`}
                className="rf-focus rounded font-medium text-ink-muted hover:text-ink underline-offset-2 hover:underline"
              >
                Details
              </Link>
              <Link
                href={`/plan?mode=destination&destination=${dest.slug}`}
                className="rf-focus rounded font-semibold text-brand hover:underline"
              >
                Plan →
              </Link>
            </div>
          </div>
        </div>
      </Card>
    </article>
  );
}
