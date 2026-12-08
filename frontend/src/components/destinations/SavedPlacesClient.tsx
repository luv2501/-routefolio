"use client";

import * as React from "react";
import Link from "next/link";
import { Compass, Heart, LogIn, Trash2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { DestinationCard } from "@/components/destinations/DestinationCard";
import {
  Badge,
  Button,
  Card,
  DestinationCardSkeleton,
  EmptyState,
  ErrorState,
  Eyebrow,
  buttonClasses,
} from "@/components/ui";
import {
  DESTINATION_CATEGORY_OPTIONS,
  fetchDestinations,
  type DestinationCategoryCode,
  type DestinationListItem,
} from "@/lib/destinations-api";
import { usePreviewShortlist } from "@/lib/preview-wishlist";
import { cn } from "@/lib/utils";

export function SavedPlacesClient() {
  const { user, isLoading: authLoading } = useAuth();
  const {
    savedSlugs,
    savedItems,
    isSynced,
    isLoadingSaved,
    savedError,
    toggleSaved,
    clearSaved,
    refreshSaved,
  } = usePreviewShortlist();

  const [selectedCategory, setSelectedCategory] = React.useState<
    DestinationCategoryCode | "ALL"
  >("ALL");
  const [guestItems, setGuestItems] = React.useState<DestinationListItem[]>([]);
  const [guestLoading, setGuestLoading] = React.useState(false);
  const [guestError, setGuestError] = React.useState<string | null>(null);
  const [retryNonce, setRetryNonce] = React.useState(0);

  // When browsing as a guest, hydrate browser shortlist items from catalog API cleanly
  React.useEffect(() => {
    if (authLoading || user || savedSlugs.length === 0) return;

    const controller = new AbortController();
    let active = true;

    async function loadGuestShortlist() {
      setGuestLoading(true);
      setGuestError(null);
      try {
        const res = await fetchDestinations(
          { page: 1, pageSize: 100, sort: "name_asc" },
          controller.signal
        );
        if (!active) return;
        const slugSet = new Set(savedSlugs);
        setGuestItems(res.items.filter((item) => slugSet.has(item.slug)));
      } catch (err) {
        if (!active) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setGuestError(
          err instanceof Error
            ? err.message
            : "Could not load your shortlisted destinations."
        );
      } finally {
        if (active) setGuestLoading(false);
      }
    }

    void loadGuestShortlist();

    return () => {
      active = false;
      controller.abort();
    };
  }, [authLoading, user, savedSlugs, retryNonce]);

  const activeItems = React.useMemo(() => {
    if (isSynced) return savedItems;
    if (savedSlugs.length === 0) return [];
    const slugSet = new Set(savedSlugs);
    return guestItems.filter((item) => slugSet.has(item.slug));
  }, [isSynced, savedItems, savedSlugs, guestItems]);

  const isLoading =
    authLoading || (isSynced ? isLoadingSaved : savedSlugs.length > 0 && guestLoading);
  const error = isSynced ? savedError : savedSlugs.length > 0 ? guestError : null;

  const filteredItems = React.useMemo(() => {
    if (selectedCategory === "ALL") return activeItems;
    return activeItems.filter(
      (item) =>
        item.category === selectedCategory ||
        item.secondaryCategories.includes(selectedCategory)
    );
  }, [activeItems, selectedCategory]);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 sm:py-12">
      {/* Editorial Header */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <Eyebrow>SAVED COLLECTION</Eyebrow>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-hero-heading">
              Saved Places
            </h1>
            <p className="text-sm leading-relaxed text-ink-muted">
              Keep your favorite Indian hill stations, beaches, heritage towns, and
              wildlife parks in one place as you compare sample budgets and start a trip
              plan.
            </p>
          </div>

          <Badge
            variant={isSynced ? "success" : "sage"}
            icon={<Heart className="h-3.5 w-3.5" />}
            className="self-start py-1"
          >
            {isSynced ? "Synced with your account" : "Browser preview shortlist"}
          </Badge>
        </div>

        {!authLoading && !user ? (
          <Card variant="muted" className="p-4 text-xs">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <p className="leading-relaxed text-ink-muted">
                These destinations are stored only in this browser. Sign in with Google or
                a Demo OTP account to sync saved destinations permanently across devices.
              </p>
              <Link
                href="/login?returnTo=/saved"
                className={buttonClasses({
                  variant: "primary",
                  size: "sm",
                  className: "shrink-0",
                })}
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign in to sync</span>
              </Link>
            </div>
          </Card>
        ) : null}
      </header>

      {/* Category Filter Row & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div
          role="group"
          aria-label="Filter saved destinations by category"
          className="flex flex-wrap items-center gap-2"
        >
          {DESTINATION_CATEGORY_OPTIONS.map((cat) => {
            const active = selectedCategory === cat.value;
            return (
              <button
                key={cat.value}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(cat.value)}
                className={cn(
                  "rf-focus rounded-md px-3 py-1.5 text-xs transition-colors cursor-pointer",
                  active
                    ? "bg-brand font-semibold text-brand-fg border border-transparent"
                    : "border border-border-subtle bg-surface font-medium text-ink hover:border-border-strong hover:bg-muted-surface"
                )}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 text-xs text-ink-muted">
          <span className="tabular-nums">
            {isLoading
              ? "Loading..."
              : filteredItems.length === 1
                ? "1 saved destination"
                : `${filteredItems.length} saved destinations`}
          </span>

          {activeItems.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void clearSaved()}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear all</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Loading / Error / Empty / Card Grid */}
      {isLoading ? (
        <div
          role="status"
          aria-label="Loading saved destinations"
          className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
        >
          {Array.from({ length: 3 }).map((_, idx) => (
            <DestinationCardSkeleton key={idx} />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load saved destinations"
          message={error}
          onRetry={() => {
            if (isSynced) void refreshSaved();
            else setRetryNonce((n) => n + 1);
          }}
        />
      ) : activeItems.length === 0 ? (
        <EmptyState
          title="No saved destinations yet"
          description="Tap the heart button on any destination card or detail guide to build a personal shortlist for upcoming trips."
          action={
            <Link
              href="/destinations"
              className={buttonClasses({ variant: "primary", size: "sm" })}
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Explore 100 Destinations</span>
            </Link>
          }
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title="No saved places in this category"
          description="Try switching back to All to see every destination you have shortlisted."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedCategory("ALL")}
            >
              Show all saved places
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((dest) => (
            <DestinationCard
              key={dest.id}
              dest={dest}
              isSaved={savedSlugs.includes(dest.slug)}
              isSynced={isSynced}
              onToggleSave={(slug) => void toggleSaved(slug, dest.id, dest)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
