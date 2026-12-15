"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Clock,
  ExternalLink,
  Heart,
  Info,
  MapPin,
  Train,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ErrorState,
  Eyebrow,
  LoadingState,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  buttonClasses,
} from "@/components/ui";
import { LazyRoutefolioMap, type MapPinItem } from "@/components/maps/LazyRoutefolioMap";
import { buildGoogleMapsPlaceUrl, isValidIndiaCoord } from "@/lib/maps";
import { formatInrFromPaise } from "@/lib/auth/types";
import {
  fetchDestinationBySlug,
  formatCategoryLabel,
  formatDurationCompact,
  formatEditorialText,
  formatRegionLabel,
  formatTransportModeLabel,
  type DestinationDetail,
} from "@/lib/destinations-api";
import { usePreviewShortlist } from "@/lib/preview-wishlist";
import { cn } from "@/lib/utils";
import { DestinationCard } from "./DestinationCard";
import { DestinationPhoto } from "./DestinationPhoto";
import { OsmHotelReferencesList } from "./OsmHotelReferencesList";
import { WeatherSummaryCard } from "./WeatherSummaryCard";

export interface DestinationDetailClientProps {
  slug: string;
}

export function DestinationDetailClient({ slug }: DestinationDetailClientProps) {
  const [destination, setDestination] = React.useState<DestinationDetail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [retryNonce, setRetryNonce] = React.useState(0);
  const [selectedMapPinId, setSelectedMapPinId] = React.useState<string | null>(null);
  const { savedSlugs, isSynced, toggleSaved } = usePreviewShortlist();

  React.useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchDestinationBySlug(slug, controller.signal);
        if (active) setDestination(data);
      } catch (err) {
        if (!active) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setError(
          err instanceof Error
            ? err.message
            : "We could not load details for this destination."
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
  }, [slug, retryNonce]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6 sm:py-12">
        <Link
          href="/destinations"
          className="rf-focus inline-flex items-center gap-1.5 rounded text-xs font-semibold text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to all destinations</span>
        </Link>
        <LoadingState
          title="Loading destination guide..."
          description="Fetching seasonal guidance, curated sights, and sample budget estimates."
        />
      </div>
    );
  }

  if (error || !destination) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6 sm:py-12">
        <Link
          href="/destinations"
          className="rf-focus inline-flex items-center gap-1.5 rounded text-xs font-semibold text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to all destinations</span>
        </Link>
        <ErrorState
          title="Destination not found"
          message={
            error ??
            "This destination is unavailable or could not be found in our catalog."
          }
          onRetry={() => setRetryNonce((n) => n + 1)}
          action={
            <Link
              href="/destinations"
              className={buttonClasses({ variant: "primary", size: "sm" })}
            >
              Browse all 100 destinations
            </Link>
          }
        />
      </div>
    );
  }

  const mapsDestinationUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${destination.lat},${destination.lng}`
  )}`;
  const isSaved = savedSlugs.includes(destination.slug);

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb">
        <Link
          href="/destinations"
          className="rf-focus inline-flex items-center gap-1.5 rounded text-xs font-semibold text-ink-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to all destinations</span>
        </Link>
      </nav>

      {/* Editorial Destination Header */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Eyebrow>
            {formatRegionLabel(destination.region)} · {destination.state}
          </Eyebrow>
        </div>

        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div className="space-y-2.5 max-w-2xl">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-hero-heading">
              {destination.name}
            </h1>
            <p className="text-sm sm:text-base leading-relaxed text-ink-muted">
              {formatEditorialText(destination.summary)}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge variant="sage">{formatCategoryLabel(destination.category)}</Badge>
              {destination.secondaryCategories.map((cat) => (
                <Badge key={cat} variant="neutral">
                  {formatCategoryLabel(cat)}
                </Badge>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="md"
                  onClick={() =>
                    void toggleSaved(destination.slug, destination.id, destination)
                  }
                  aria-pressed={isSaved}
                  aria-label={
                    isSaved
                      ? `Remove ${destination.name} from saved places`
                      : `Save ${destination.name}`
                  }
                >
                  <Heart
                    className={cn(
                      "h-4 w-4 transition-colors",
                      isSaved ? "fill-terracotta text-terracotta" : "text-ink"
                    )}
                    aria-hidden="true"
                  />
                  <span>{isSaved ? "Saved" : "Save"}</span>
                </Button>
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

            <a
              href={mapsDestinationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses({ variant: "outline", size: "md" })}
            >
              <MapPin className="h-4 w-4 text-brand" aria-hidden="true" />
              <span>Open in Google Maps</span>
              <ExternalLink className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            </a>
            <Link
              href={`/plan?mode=destination&destination=${destination.slug}`}
              className={buttonClasses({ variant: "primary", size: "md" })}
            >
              Plan my trip →
            </Link>
          </div>
        </div>

        {isSaved ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border-subtle bg-muted-surface px-4 py-2 text-xs text-ink-muted"
          >
            <span>
              <span className="font-semibold text-ink">
                {isSynced
                  ? `Saved to your account (${savedSlugs.length})`
                  : `Saved to local preview shortlist (${savedSlugs.length})`}
              </span>{" "}
              {isSynced
                ? "— synced across destinations and trip plans."
                : "— stored in this browser only until you sign in."}
            </span>
            <Link
              href="/saved"
              className="rf-focus rounded font-semibold text-brand underline underline-offset-2"
            >
              Go to Saved Places →
            </Link>
          </div>
        ) : null}
      </header>

      {/* Destination Hero Photograph */}
      <div className="relative aspect-[4/3] sm:aspect-[16/9] w-full overflow-hidden rounded-lg border border-border-subtle bg-muted-surface">
        <DestinationPhoto
          src={destination.imageUrl}
          alt={`${destination.name}, ${destination.state}`}
          name={destination.name}
          state={destination.state}
          sizes="(max-width: 768px) 100vw, 1024px"
          priority
        />
      </div>

      {/* Editorial Body & Sticky Sample Estimates Sidebar */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Main Column: Overview, Activities & Curated Spots */}
        <div className="space-y-8 lg:col-span-7 min-w-0">
          <section className="space-y-3">
            <h2 className="font-display text-xl font-bold tracking-tight text-ink">
              Overview
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted">
              {formatEditorialText(destination.description)}
            </p>
          </section>

          {destination.activities.length > 0 ? (
            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold tracking-tight text-ink">
                Typical Experiences
              </h2>
              <div className="flex flex-wrap gap-2">
                {destination.activities.map((activity) => (
                  <Badge key={activity} variant="outline" className="py-1 text-xs">
                    {activity}
                  </Badge>
                ))}
              </div>
            </section>
          ) : null}

          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold tracking-tight text-ink">
                Explore {destination.name} on the map
              </h2>
            </div>

            {(() => {
              const pins: MapPinItem[] = [];
              if (isValidIndiaCoord(destination.lat, destination.lng)) {
                pins.push({
                  id: "destination-hub",
                  lat: destination.lat,
                  lng: destination.lng,
                  label: `${destination.name}, ${destination.state}`,
                  sublabel: `Destination centre · Hub: ${destination.nearestHubCity}`,
                  badge: "Hub",
                  kind: "destination",
                  googleMapsUrl: buildGoogleMapsPlaceUrl({
                    lat: destination.lat,
                    lng: destination.lng,
                    query: `${destination.name}, ${destination.state}`,
                  }),
                });
              }
              destination.curatedSpots.forEach((spot, idx) => {
                if (!isValidIndiaCoord(spot.lat, spot.lng)) return;
                pins.push({
                  id: spot.id,
                  lat: spot.lat,
                  lng: spot.lng,
                  label: spot.name,
                  sublabel: `${spot.category} · ~${formatDurationCompact(spot.defaultDurationMins)} visit`,
                  sequenceNumber: idx + 1,
                  kind: "attraction",
                  googleMapsUrl: buildGoogleMapsPlaceUrl({
                    lat: spot.lat,
                    lng: spot.lng,
                    query: spot.name,
                  }),
                });
              });
              return (
                <LazyRoutefolioMap
                  title={`Explore ${destination.name}`}
                  pins={pins}
                  selectedPinId={selectedMapPinId}
                  onSelectPin={setSelectedMapPinId}
                  sequenceDisclaimer="Pins mark the destination hub and numbered curated attractions."
                />
              );
            })()}
          </section>

          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold tracking-tight text-ink">
                Curated Places to Visit ({destination.curatedSpots.length})
              </h2>
            </div>

            <div className="space-y-3">
              {destination.curatedSpots.map((spot) => {
                const spotMapsUrl = buildGoogleMapsPlaceUrl({
                  lat: spot.lat,
                  lng: spot.lng,
                  query: spot.name,
                });
                const isFocused = selectedMapPinId === spot.id;
                return (
                  <Card
                    key={spot.id}
                    className={
                      isFocused
                        ? "p-4 sm:p-5 space-y-2.5 border-brand ring-1 ring-brand/30"
                        : "p-4 sm:p-5 space-y-2.5"
                    }
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <h3 className="font-display text-base font-bold tracking-tight text-ink">
                          {spot.name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                          <Badge variant="neutral">{spot.category}</Badge>
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>
                              ~{formatDurationCompact(spot.defaultDurationMins)} visit
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-ink-muted">
                      {spot.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                      {isValidIndiaCoord(spot.lat, spot.lng) ? (
                        <button
                          type="button"
                          onClick={() => setSelectedMapPinId(spot.id)}
                          className="rf-focus inline-flex items-center gap-1 rounded font-semibold text-brand hover:underline cursor-pointer"
                        >
                          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{isFocused ? "Focused on map" : "Focus on map"}</span>
                        </button>
                      ) : null}
                      <a
                        href={spotMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rf-focus inline-flex items-center gap-1 rounded font-medium text-ink-muted hover:text-ink hover:underline"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>Open in Google Maps</span>
                      </a>
                      {spot.sourceUrl ? (
                        <a
                          href={spot.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rf-focus inline-flex items-center gap-1 rounded text-ink-muted underline underline-offset-2 hover:text-ink"
                        >
                          <span>Reference notes</span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>

          {destination.realHotelReferences &&
          destination.realHotelReferences.length > 0 ? (
            <section className="space-y-3">
              <OsmHotelReferencesList
                destinationName={destination.name}
                references={destination.realHotelReferences}
              />
            </section>
          ) : null}
        </div>

        {/* Sidebar: Seasonal Timing & Sample Sandbox Cost Tiers */}
        <aside className="space-y-5 lg:col-span-5 lg:sticky lg:top-20 min-w-0">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Seasonal &amp; Transit Guide</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-ink">
                  <Calendar className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                  <span>Best months to visit</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {destination.bestMonths.map((month) => (
                    <Badge key={month} variant="sage">
                      {month}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-border-subtle pt-3">
                <div>
                  <span className="text-ink-muted block">Suggested stay</span>
                  <span className="font-semibold text-ink tabular-nums">
                    {destination.idealNightsMin}–{destination.idealNightsMax} nights
                  </span>
                </div>
                <div>
                  <span className="text-ink-muted block">Nearest transit hub</span>
                  <span className="font-semibold text-ink inline-flex items-center gap-1">
                    <Train className="h-3 w-3 text-brand shrink-0" aria-hidden="true" />
                    <span>{destination.nearestHubCity}</span>
                  </span>
                </div>
              </div>

              <div className="border-t border-border-subtle pt-3">
                <a
                  href={mapsDestinationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rf-focus inline-flex items-center gap-1.5 rounded font-semibold text-brand hover:underline"
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Open {destination.name} pin in Google Maps</span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </CardContent>
          </Card>

          <WeatherSummaryCard
            slug={destination.slug}
            destinationName={destination.name}
          />

          <Card>
            <CardHeader className="space-y-2">
              <Badge
                variant="warning"
                icon={<Info className="h-3.5 w-3.5" />}
                className="self-start"
              >
                Sample Cost Estimates · Not Live Pricing
              </Badge>
              <CardTitle>Estimated Stay &amp; Travel Tiers</CardTitle>
              <p className="text-xs text-ink-muted tabular-nums">
                Sample range for {destination.idealNightsMin}–{destination.idealNightsMax}{" "}
                nights · 2 adults
              </p>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="divide-y divide-border-subtle rounded-md border border-border-subtle bg-muted-surface">
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <div>
                    <div className="font-semibold text-ink">Budget tier</div>
                    <div className="text-[11px] text-ink-muted">
                      Essential stays &amp; rail/bus routes
                    </div>
                  </div>
                  <div className="font-display text-base font-bold text-ink tabular-nums">
                    {formatInrFromPaise(destination.budgetLowPaise)}
                  </div>
                </div>

                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <div>
                    <div className="font-semibold text-ink">Balanced tier</div>
                    <div className="text-[11px] text-ink-muted">
                      Comfortable boutique stays &amp; flexible transit
                    </div>
                  </div>
                  <div className="font-display text-base font-bold text-ink tabular-nums">
                    {formatInrFromPaise(destination.budgetMidPaise)}
                  </div>
                </div>

                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <div>
                    <div className="font-semibold text-ink">Comfort tier</div>
                    <div className="text-[11px] text-ink-muted">
                      Premium resorts &amp; faster flights/express
                    </div>
                  </div>
                  <div className="font-display text-base font-bold text-ink tabular-nums">
                    {formatInrFromPaise(destination.budgetComfortPaise)}
                  </div>
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-ink-muted">
                {destination.budgetNotes}
              </p>

              {destination.sampleStays.length > 0 ? (
                <div className="space-y-2 border-t border-border-subtle pt-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink">Sample stay estimates</span>
                    <span className="text-[11px] text-ink-muted">Per night est.</span>
                  </div>
                  <ul className="space-y-2">
                    {destination.sampleStays.map((stay) => (
                      <li
                        key={stay.id}
                        className="flex items-start justify-between gap-2 text-[11px]"
                      >
                        <span className="text-ink-muted leading-snug break-words">
                          {stay.name}
                        </span>
                        <span className="font-semibold text-ink shrink-0 tabular-nums">
                          {formatInrFromPaise(stay.pricePerNightPaise)}/nt
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {destination.sampleTransports.length > 0 ? (
                <div className="space-y-2 border-t border-border-subtle pt-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink">
                      Sample transit connections
                    </span>
                    <span className="text-[11px] text-ink-muted">Per person est.</span>
                  </div>
                  <ul className="space-y-2">
                    {destination.sampleTransports.slice(0, 3).map((tr) => (
                      <li
                        key={tr.id}
                        className="flex items-start justify-between gap-2 text-[11px]"
                      >
                        <span className="text-ink-muted leading-snug break-words">
                          {tr.originCode && tr.arrivalCode && tr.mode !== "BUS"
                            ? `${tr.originCode} → ${tr.arrivalCode} (${tr.arrivalCity ?? tr.originCity})`
                            : `From ${tr.originCity}`}{" "}
                          · {formatTransportModeLabel(tr.mode)} ·{" "}
                          {formatDurationCompact(tr.durationMins)}
                        </span>
                        <span className="font-semibold text-ink shrink-0 tabular-nums">
                          {formatInrFromPaise(tr.pricePerPersonPaise)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="flex flex-col gap-2.5 pt-2">
                <Link
                  href={`/plan?mode=destination&destination=${destination.slug}`}
                  className={buttonClasses({
                    variant: "primary",
                    size: "md",
                    className: "w-full",
                  })}
                >
                  Plan my trip to {destination.name} →
                </Link>
                <Link
                  href={`/discover?destination=${destination.slug}`}
                  className={buttonClasses({
                    variant: "outline",
                    size: "sm",
                    className: "w-full",
                  })}
                >
                  Browse stays &amp; transport
                </Link>
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>

      {/* Related Destinations from Live Database Catalog */}
      {destination.relatedDestinations.length > 0 ? (
        <section
          aria-labelledby="related-destinations-heading"
          className="space-y-5 border-t border-border-subtle pt-8"
        >
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div className="space-y-1">
              <Eyebrow>CONTINUE EXPLORING</Eyebrow>
              <h2
                id="related-destinations-heading"
                className="font-display text-2xl font-bold tracking-tight text-ink"
              >
                Nearby &amp; Similar Destinations
              </h2>
            </div>

            <Link
              href="/destinations"
              className="rf-focus shrink-0 rounded text-xs font-semibold text-brand underline underline-offset-2 hover:opacity-85"
            >
              Browse all destinations →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {destination.relatedDestinations.map((rel) => (
              <DestinationCard
                key={rel.id}
                dest={rel}
                isSaved={savedSlugs.includes(rel.slug)}
                isSynced={isSynced}
                onToggleSave={(s) => void toggleSaved(s, rel.id, rel)}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
