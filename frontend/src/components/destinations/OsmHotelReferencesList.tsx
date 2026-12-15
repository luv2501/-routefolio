"use client";

import { Building2, ExternalLink, MapPin } from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  buttonClasses,
} from "@/components/ui";
import type { OsmHotelReference } from "@/lib/discovery-api";
import { buildGoogleMapsPlaceUrl } from "@/lib/maps";

export interface OsmHotelReferencesListProps {
  destinationName: string;
  references: OsmHotelReference[];
}

function formatOsmCategory(cat: string): string {
  return cat.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
}

/**
 * Displays real-world OpenStreetMap (ODbL) property references purely as geographical
 * references. Explicitly never associates simulated prices, ratings, or booking availability.
 */
export function OsmHotelReferencesList({
  destinationName,
  references,
}: OsmHotelReferencesListProps) {
  if (!references || references.length === 0) return null;

  return (
    <Card>
      <CardHeader className="pb-3 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm sm:text-base flex items-center gap-2">
            <Building2 className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
            <span>Nearby Stays · {destinationName}</span>
          </CardTitle>
          <Badge variant="neutral">Location reference</Badge>
        </div>
        <p className="text-xs text-ink-muted">
          Verified local property names and map pins for location planning only. Live room
          rates and availability are not shown; check Sample Cost Estimates for stay
          budgets.
        </p>
      </CardHeader>

      <CardContent className="space-y-2.5 text-xs">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {references.map((ref) => (
            <div
              key={ref.osmId}
              className="flex flex-col justify-between gap-2 rounded-lg border border-border-subtle bg-muted-surface p-3"
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-ink">{ref.name}</span>
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    {formatOsmCategory(ref.category)}
                  </Badge>
                </div>
                <p className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{ref.locality}</span>
                </p>
                {ref.amenities.length > 0 ? (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {ref.amenities.map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 text-[10px] text-ink-muted"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[10px] text-ink-subtle">
                  No live rates · Map listing only
                </span>
                <div className="flex items-center gap-1.5">
                  <a
                    href={buildGoogleMapsPlaceUrl({
                      lat: ref.lat,
                      lng: ref.lng,
                      query: ref.name,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClasses({ variant: "outline", size: "sm" })}
                  >
                    <span>Map</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                  <a
                    href={ref.osmUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rf-focus rounded px-1.5 py-1 text-[11px] text-ink-muted hover:text-ink hover:underline"
                  >
                    OSM
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>

        <p className="text-[10px] text-ink-subtle">
          Property reference data{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-ink"
          >
            © OpenStreetMap contributors (ODbL)
          </a>
          .
        </p>
      </CardContent>
    </Card>
  );
}
