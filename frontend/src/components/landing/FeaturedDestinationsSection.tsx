"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { Heart, Landmark, Mountain, Trees, Waves } from "lucide-react";
import { Card, Eyebrow, Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui";
import {
  FEATURED_DESTINATIONS,
  type LandingFilterCategory,
} from "@/lib/featured-destinations";
import { cn } from "@/lib/utils";

const FILTER_OPTIONS: ReadonlyArray<{
  id: LandingFilterCategory;
  label: string;
  Icon?: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}> = [
  { id: "all", label: "All" },
  { id: "mountains", label: "Mountains", Icon: Mountain },
  { id: "beaches", label: "Beaches", Icon: Waves },
  { id: "heritage", label: "Heritage", Icon: Landmark },
  { id: "nature", label: "Nature", Icon: Trees },
];

export function FeaturedDestinationsSection() {
  const [selectedCategory, setSelectedCategory] =
    React.useState<LandingFilterCategory>("all");
  const [savedPreviewSlugs, setSavedPreviewSlugs] = React.useState<string[]>([]);

  const visibleDestinations = React.useMemo(() => {
    if (selectedCategory === "all") return FEATURED_DESTINATIONS;
    return FEATURED_DESTINATIONS.filter((dest) =>
      dest.filterCategories.includes(selectedCategory)
    );
  }, [selectedCategory]);

  function toggleSavedPreview(slug: string) {
    setSavedPreviewSlugs((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug]
    );
  }

  return (
    <section id="destinations" className="space-y-6 min-w-0">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div className="space-y-1.5">
          <Eyebrow>DISCOVER INDIA</Eyebrow>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            Somewhere worth going.
          </h2>
          <p className="text-sm text-ink-muted">
            Handpicked Indian destinations with sample 3-night stay and travel estimates
            (2 adults, sandbox guide).
          </p>
        </div>

        <Link
          href="/destinations"
          className="rf-focus shrink-0 rounded text-xs font-semibold text-brand underline underline-offset-2 hover:opacity-85 transition-opacity"
        >
          Explore all 100 destinations →
        </Link>
      </div>

      {/* Category Filter Pills */}
      <div
        role="group"
        aria-label="Filter destinations by category"
        className="flex flex-wrap items-center gap-2"
      >
        {FILTER_OPTIONS.map(({ id, label, Icon }) => {
          const active = selectedCategory === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedCategory(id)}
              className={cn(
                "rf-focus inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs transition-colors duration-150 cursor-pointer",
                active
                  ? "bg-brand font-semibold text-brand-fg border border-transparent"
                  : "border border-border-subtle bg-surface font-medium text-ink hover:border-border-strong hover:bg-muted-surface"
              )}
            >
              {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} /> : null}
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Explicit Local-Only Shortlist Notice */}
      {savedPreviewSlugs.length > 0 ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border-subtle bg-muted-surface px-4 py-2.5 text-xs"
        >
          <p className="text-ink-muted">
            <span className="font-semibold text-ink">
              Local preview shortlist ({savedPreviewSlugs.length})
            </span>{" "}
            — stored only in this browser tab, not synced to your account.
          </p>
          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/saved"
              className="rf-focus rounded font-semibold text-brand underline underline-offset-2"
            >
              Go to Saved Places →
            </Link>
            <button
              type="button"
              onClick={() => setSavedPreviewSlugs([])}
              className="rf-focus rounded text-ink-muted hover:text-ink underline underline-offset-2 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      ) : null}

      {/* Curated 3-Column Equal-Height 4:3 Editorial Destination Cards */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {visibleDestinations.map((dest) => {
          const isSaved = savedPreviewSlugs.includes(dest.slug);
          return (
            <article key={dest.slug} className="min-w-0 flex">
              <Card
                variant="interactive"
                className="group flex h-full w-full flex-col overflow-hidden"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted-surface">
                  <Image
                    src={dest.image}
                    alt={dest.alt}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className={cn(
                      "object-cover transition-transform duration-300 ease-out group-hover:scale-[1.025]",
                      dest.imagePositionClass
                    )}
                  />

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => toggleSavedPreview(dest.slug)}
                        aria-pressed={isSaved}
                        aria-label={
                          isSaved
                            ? `Remove ${dest.name} from local preview shortlist`
                            : `Add ${dest.name} to local preview shortlist`
                        }
                        className="rf-focus absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full border border-border-subtle bg-surface text-ink transition-colors hover:border-border-strong cursor-pointer"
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
                      {isSaved
                        ? "In local preview only — synced saving opens in Saved Places"
                        : "Add to local preview only (not synced to account)"}
                    </TooltipContent>
                  </Tooltip>
                </div>

                <div className="flex flex-1 flex-col justify-between space-y-3 p-5">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-terracotta">
                      {dest.tagLine}
                    </div>
                    <h3 className="font-display text-lg font-bold tracking-tight text-ink">
                      {dest.name}
                    </h3>
                    <p className="text-xs leading-relaxed text-ink-muted">
                      {dest.state} · {dest.blurb}
                    </p>
                  </div>

                  <div className="flex items-end justify-between gap-2 border-t border-border-subtle pt-3 text-xs">
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-semibold text-ink tabular-nums">
                        From {dest.priceDisplay}{" "}
                        <span className="font-normal text-ink-muted">
                          · Est. stay &amp; travel
                        </span>
                      </div>
                      <div className="text-[11px] text-ink-muted tabular-nums">
                        {dest.sampleMeta}
                      </div>
                    </div>

                    <Link
                      href={`/plan?mode=destination&destination=${dest.slug}`}
                      className="rf-focus shrink-0 rounded font-semibold text-brand hover:underline"
                    >
                      Plan →
                    </Link>
                  </div>
                </div>
              </Card>
            </article>
          );
        })}
      </div>
    </section>
  );
}
