"use client";

import * as React from "react";
import Link from "next/link";
import { ExternalLink, Search } from "lucide-react";
import { Badge, Card, EmptyState, ErrorState, Input, Skeleton } from "@/components/ui";
import { fetchDestinations, type DestinationListItem } from "@/lib/destinations-api";

export function CatalogPhotoCreditsRegistry() {
  const [items, setItems] = React.useState<DestinationListItem[]>([]);
  const [filterText, setFilterText] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [retryNonce, setRetryNonce] = React.useState(0);

  React.useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadCatalogAttributions() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchDestinations(
          { sort: "name_asc", page: 1, pageSize: 100 },
          controller.signal
        );
        if (active) setItems(res.items);
      } catch (err) {
        if (!active) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not load catalog photo credits right now."
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadCatalogAttributions();

    return () => {
      active = false;
      controller.abort();
    };
  }, [retryNonce]);

  const filteredItems = React.useMemo(() => {
    const clean = filterText.trim().toLowerCase();
    if (!clean) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(clean) ||
        item.state.toLowerCase().includes(clean) ||
        item.imageAttribution.toLowerCase().includes(clean) ||
        item.imageLicense.toLowerCase().includes(clean)
    );
  }, [items, filterText]);

  return (
    <section aria-labelledby="catalog-credits-heading" className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <h2
            id="catalog-credits-heading"
            className="font-display text-xl sm:text-2xl font-bold tracking-tight text-ink"
          >
            Curated 100-Destination Catalog Registry
          </h2>
          <p className="text-xs leading-relaxed text-ink-muted">
            Verified creator attribution, Wikimedia Commons source pages, and open-license
            deeds loaded live from our destination catalog.
          </p>
        </div>

        <div className="w-full sm:w-72 shrink-0">
          <label htmlFor="credits-filter-input" className="sr-only">
            Filter catalog credits
          </label>
          <Input
            id="credits-filter-input"
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter by destination or author..."
            leadingIcon={<Search className="h-3.5 w-3.5" />}
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-2.5" role="status" aria-label="Loading photo credits">
          {Array.from({ length: 5 }).map((_, idx) => (
            <Skeleton key={idx} className="h-16 w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load catalog credits"
          message={error}
          onRetry={() => setRetryNonce((n) => n + 1)}
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title="No attributions match that filter"
          description="Try clearing your search term to view all destination photography credits."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="divide-y divide-border-subtle">
            {filteredItems.map((dest) => (
              <div
                key={dest.id}
                className="flex flex-col justify-between gap-3 p-4 text-xs sm:flex-row sm:items-center"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/destinations/${dest.slug}`}
                      className="rf-focus rounded font-display text-sm font-bold text-ink hover:text-brand hover:underline"
                    >
                      {dest.name}
                    </Link>
                    <span className="text-ink-muted">{dest.state}</span>
                    <Badge variant="sage">{dest.imageLicense}</Badge>
                  </div>
                  <p className="text-ink-muted">
                    Author / Credit:{" "}
                    <span className="font-medium text-ink">{dest.imageAttribution}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 shrink-0">
                  <a
                    href={dest.imageSourcePage}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rf-focus inline-flex items-center gap-1 rounded font-semibold text-brand underline underline-offset-2 hover:opacity-85"
                  >
                    <span>Wikimedia Source</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                  <a
                    href={dest.imageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rf-focus inline-flex items-center gap-1 rounded text-ink-muted underline underline-offset-2 hover:text-ink"
                  >
                    <span>Image File</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                  <a
                    href={dest.imageLicenseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rf-focus inline-flex items-center gap-1 rounded text-ink-muted underline underline-offset-2 hover:text-ink"
                  >
                    <span>License Deed</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </section>
  );
}
