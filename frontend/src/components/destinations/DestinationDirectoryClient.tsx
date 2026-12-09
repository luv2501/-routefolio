"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Info,
  Landmark,
  Mountain,
  RotateCcw,
  Search,
  Sun,
  Trees,
  Waves,
  X,
} from "lucide-react";
import {
  Badge,
  Button,
  DestinationCardSkeleton,
  EmptyState,
  ErrorState,
  Eyebrow,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui";
import {
  BEST_MONTH_OPTIONS,
  BUDGET_CEILING_OPTIONS,
  DESTINATION_CATEGORY_OPTIONS,
  DESTINATION_SORT_OPTIONS_LIST,
  INDIA_REGION_OPTIONS,
  fetchDestinations,
  type BestMonthCode,
  type DestinationCategoryCode,
  type DestinationListItem,
  type DestinationSortOption,
  type IndiaRegionCode,
} from "@/lib/destinations-api";
import { usePreviewShortlist } from "@/lib/preview-wishlist";
import { cn } from "@/lib/utils";
import { DestinationCard } from "./DestinationCard";

const PAGE_SIZE = 12;

const CATEGORY_ICON_MAP: Record<
  DestinationCategoryCode,
  React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>
> = {
  MOUNTAINS: Mountain,
  BEACHES: Waves,
  HERITAGE: Landmark,
  NATURE: Trees,
  SPIRITUAL: Sun,
  METRO: Building2,
};

function parseRegionParam(raw: string | null): IndiaRegionCode | "ALL" {
  const upper = (raw ?? "").trim().toUpperCase();
  const match = INDIA_REGION_OPTIONS.find((opt) => opt.value === upper);
  return match ? match.value : "ALL";
}

function parseCategoryParam(raw: string | null): DestinationCategoryCode | "ALL" {
  const upper = (raw ?? "").trim().toUpperCase();
  const match = DESTINATION_CATEGORY_OPTIONS.find((opt) => opt.value === upper);
  return match ? match.value : "ALL";
}

function parseMonthParam(raw: string | null): BestMonthCode | "ALL" {
  const clean = (raw ?? "").trim();
  if (!clean) return "ALL";
  const normalized = clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
  const match = BEST_MONTH_OPTIONS.find((opt) => opt.value === normalized);
  return match ? match.value : "ALL";
}

function parseBudgetParam(raw: string | null): string {
  const clean = (raw ?? "").trim();
  const match = BUDGET_CEILING_OPTIONS.find((opt) => opt.value === clean);
  return match ? match.value : "ALL";
}

function parseSortParam(raw: string | null): DestinationSortOption {
  const clean = (raw ?? "").trim();
  const match = DESTINATION_SORT_OPTIONS_LIST.find((opt) => opt.value === clean);
  return match ? match.value : "featured";
}

function parsePageParam(raw: string | null): number {
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 100 ? parsed : 1;
}

function buildPageList(
  currentPage: number,
  totalPages: number
): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const windowStart = Math.max(2, currentPage - 1);
  const windowEnd = Math.min(totalPages - 1, currentPage + 1);

  if (windowStart > 2) pages.push("ellipsis");
  for (let p = windowStart; p <= windowEnd; p += 1) {
    pages.push(p);
  }
  if (windowEnd < totalPages - 1) pages.push("ellipsis");
  pages.push(totalPages);
  return pages;
}

export function DestinationDirectoryClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const resultsTopRef = React.useRef<HTMLDivElement | null>(null);

  const urlQ = searchParams.get("q") ?? "";
  const urlRegion = parseRegionParam(searchParams.get("region"));
  const urlCategory = parseCategoryParam(searchParams.get("category"));
  const urlMonth = parseMonthParam(searchParams.get("month"));
  const urlBudgetValue = parseBudgetParam(searchParams.get("budget"));
  const urlSort = parseSortParam(searchParams.get("sort"));
  const urlPage = parsePageParam(searchParams.get("page"));

  const maxBudgetPaise = React.useMemo(() => {
    const match = BUDGET_CEILING_OPTIONS.find((opt) => opt.value === urlBudgetValue);
    return match ? match.paise : null;
  }, [urlBudgetValue]);

  const [searchDraft, setSearchDraft] = React.useState<{
    baseUrlQ: string;
    value: string;
  } | null>(null);
  const searchInput =
    searchDraft && searchDraft.baseUrlQ === urlQ ? searchDraft.value : urlQ;
  const [items, setItems] = React.useState<DestinationListItem[]>([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [catalogCount, setCatalogCount] = React.useState(100);
  const [totalPages, setTotalPages] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [retryNonce, setRetryNonce] = React.useState(0);
  const { savedSlugs, isSynced, toggleSaved, clearSaved } = usePreviewShortlist();

  const updateUrlParams = React.useCallback(
    (
      patch: Partial<{
        q: string;
        region: IndiaRegionCode | "ALL";
        category: DestinationCategoryCode | "ALL";
        month: BestMonthCode | "ALL";
        budget: string;
        sort: DestinationSortOption;
        page: number;
      }>,
      options?: { scrollToResults?: boolean }
    ) => {
      const next = new URLSearchParams(searchParams.toString());

      const setOrDelete = (key: string, val: string | undefined, defaultVal: string) => {
        if (val === undefined) return;
        const clean = val.trim();
        if (!clean || clean === defaultVal) {
          next.delete(key);
        } else {
          next.set(key, clean);
        }
      };

      setOrDelete("q", patch.q, "");
      setOrDelete("region", patch.region, "ALL");
      setOrDelete("category", patch.category, "ALL");
      setOrDelete("month", patch.month, "ALL");
      setOrDelete("budget", patch.budget, "ALL");
      setOrDelete("sort", patch.sort, "featured");

      if (patch.page !== undefined) {
        if (patch.page <= 1) next.delete("page");
        else next.set("page", String(patch.page));
      }

      const qs = next.toString();
      router.replace(qs ? `/destinations?${qs}` : "/destinations", { scroll: false });

      if (options?.scrollToResults) {
        resultsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [router, searchParams]
  );

  // Debounce typed search updates to preserve smooth typing and public rate limits
  React.useEffect(() => {
    if (!searchDraft || searchDraft.baseUrlQ !== urlQ) return;
    const trimmedInput = searchDraft.value.trim();
    const trimmedUrl = urlQ.trim();
    if (trimmedInput === trimmedUrl) return;

    const timer = window.setTimeout(() => {
      updateUrlParams({ q: trimmedInput, page: 1 });
    }, 300);

    return () => window.clearTimeout(timer);
  }, [searchDraft, urlQ, updateUrlParams]);

  React.useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchDestinations(
          {
            q: urlQ,
            region: urlRegion,
            category: urlCategory,
            month: urlMonth,
            maxBudgetPaise,
            sort: urlSort,
            page: urlPage,
            pageSize: PAGE_SIZE,
          },
          controller.signal
        );

        if (!active) return;
        setItems(res.items);
        setTotalCount(res.totalCount);
        setCatalogCount(res.catalogCount);
        setTotalPages(res.totalPages);
      } catch (err) {
        if (!active) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setError(
          err instanceof Error
            ? err.message
            : "We could not load curated destinations right now. Please try again."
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
  }, [
    urlQ,
    urlRegion,
    urlCategory,
    urlMonth,
    maxBudgetPaise,
    urlSort,
    urlPage,
    retryNonce,
  ]);

  const hasActiveFilters = Boolean(
    urlQ.trim() ||
    urlRegion !== "ALL" ||
    urlCategory !== "ALL" ||
    urlMonth !== "ALL" ||
    urlBudgetValue !== "ALL" ||
    urlSort !== "featured"
  );

  function handleResetFilters() {
    setSearchDraft(null);
    router.replace("/destinations", { scroll: false });
  }

  function handleSearchSubmit(event: React.FormEvent) {
    event.preventDefault();
    const nextQ = searchInput.trim();
    setSearchDraft(null);
    updateUrlParams({ q: nextQ, page: 1 });
  }

  const pageButtons = buildPageList(urlPage, totalPages);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 sm:py-12">
      {/* Editorial Header */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <Eyebrow>DISCOVER INDIA</Eyebrow>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-hero-heading">
              Curated Indian Destinations
            </h1>
            <p className="text-sm leading-relaxed text-ink-muted">
              Explore all {catalogCount} destinations across Indian States and Union
              Territories with seasonal guidance, curated sights, and transparent sample
              stay-and-travel ranges.
            </p>
          </div>

          <Badge
            variant="neutral"
            icon={<Info className="h-3.5 w-3.5" />}
            className="self-start py-1 whitespace-normal text-left max-w-full"
          >
            Sample sandbox estimates · Not live pricing
          </Badge>
        </div>
      </header>

      {/* Filter & Search Panel */}
      <section
        aria-label="Filter and search curated destinations"
        className="rounded-lg border border-border-subtle bg-surface p-4 sm:p-5 space-y-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          {/* Keyword Search */}
          <form
            onSubmit={handleSearchSubmit}
            className="sm:col-span-2 lg:col-span-4 min-w-0"
          >
            <label htmlFor="dest-search-input" className="sr-only">
              Search destinations by city, state, or hub
            </label>
            <Input
              id="dest-search-input"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchDraft({ baseUrlQ: urlQ, value: e.target.value })}
              placeholder="Search city, state, or hub..."
              leadingIcon={<Search className="h-4 w-4" />}
              trailingAddon={
                searchInput ? (
                  <button
                    type="button"
                    aria-label="Clear search query"
                    onClick={() => {
                      setSearchDraft(null);
                      updateUrlParams({ q: "", page: 1 });
                    }}
                    className="rf-focus flex h-6 w-6 items-center justify-center rounded text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null
              }
            />
          </form>

          {/* Region Select */}
          <div className="lg:col-span-2 min-w-0">
            <Select
              value={urlRegion}
              onValueChange={(value) =>
                updateUrlParams({ region: value as IndiaRegionCode | "ALL", page: 1 })
              }
            >
              <SelectTrigger aria-label="Filter by Indian region">
                <SelectValue placeholder="All regions" />
              </SelectTrigger>
              <SelectContent>
                {INDIA_REGION_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Budget Ceiling Select */}
          <div className="lg:col-span-2 min-w-0">
            <Select
              value={urlBudgetValue}
              onValueChange={(value) => updateUrlParams({ budget: value, page: 1 })}
            >
              <SelectTrigger aria-label="Filter by estimated starting budget">
                <SelectValue placeholder="Any budget" />
              </SelectTrigger>
              <SelectContent>
                {BUDGET_CEILING_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Season / Best Month Select */}
          <div className="lg:col-span-2 min-w-0">
            <Select
              value={urlMonth}
              onValueChange={(value) =>
                updateUrlParams({ month: value as BestMonthCode | "ALL", page: 1 })
              }
            >
              <SelectTrigger aria-label="Filter by best travel month">
                <SelectValue placeholder="Any season" />
              </SelectTrigger>
              <SelectContent>
                {BEST_MONTH_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Sort Order Select */}
          <div className="lg:col-span-2 min-w-0">
            <Select
              value={urlSort}
              onValueChange={(value) =>
                updateUrlParams({ sort: value as DestinationSortOption, page: 1 })
              }
            >
              <SelectTrigger aria-label="Sort destinations">
                <SelectValue placeholder="Featured" />
              </SelectTrigger>
              <SelectContent>
                {DESTINATION_SORT_OPTIONS_LIST.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Category Filter Pills & Reset Action */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3.5">
          <div
            role="group"
            aria-label="Filter destinations by category"
            className="flex flex-wrap items-center gap-2"
          >
            {DESTINATION_CATEGORY_OPTIONS.map((cat) => {
              const isActive = urlCategory === cat.value;
              const Icon = cat.value !== "ALL" ? CATEGORY_ICON_MAP[cat.value] : undefined;
              return (
                <button
                  key={cat.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => updateUrlParams({ category: cat.value, page: 1 })}
                  className={cn(
                    "rf-focus inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs transition-colors duration-150 cursor-pointer",
                    isActive
                      ? "bg-brand font-semibold text-brand-fg border border-transparent"
                      : "border border-border-subtle bg-surface font-medium text-ink hover:border-border-strong hover:bg-muted-surface"
                  )}
                >
                  {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden /> : null}
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>

          {hasActiveFilters ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleResetFilters}
              className="shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset filters</span>
            </Button>
          ) : null}
        </div>
      </section>

      {/* Results Header & Count */}
      <div
        ref={resultsTopRef}
        className="scroll-mt-20 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted"
      >
        <h2 className="sr-only">Matching curated destinations</h2>
        <p aria-live="polite" className="tabular-nums">
          {loading
            ? "Loading curated destinations..."
            : error
              ? "Catalog temporarily unavailable."
              : totalCount === 1
                ? "1 destination found"
                : `${totalCount} destinations found`}
        </p>

        {totalPages > 1 && !loading && !error ? (
          <span className="tabular-nums">
            Page {urlPage} of {totalPages}
          </span>
        ) : null}
      </div>

      {/* Honest Wishlist Status Notice */}
      {savedSlugs.length > 0 ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border-subtle bg-muted-surface px-4 py-2.5 text-xs"
        >
          <p className="text-ink-muted">
            <span className="font-semibold text-ink">
              {isSynced
                ? `Saved Places (${savedSlugs.length})`
                : `Local preview shortlist (${savedSlugs.length})`}
            </span>{" "}
            {isSynced
              ? "— synced with your account."
              : "— stored in this browser only until you sign in."}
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
              onClick={() => void clearSaved()}
              className="rf-focus rounded text-ink-muted hover:text-ink underline underline-offset-2 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      ) : null}

      {/* Loading / Error / Empty / Destination Grid */}
      {loading ? (
        <div
          role="status"
          aria-label="Loading destination cards"
          className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <DestinationCardSkeleton key={idx} />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load destinations"
          message={error}
          fallbackNote="Our curated Indian destination guide is temporarily unreachable. Check your connection or try refreshing in a moment."
          onRetry={() => setRetryNonce((n) => n + 1)}
          action={
            hasActiveFilters ? (
              <Button variant="ghost" size="sm" onClick={handleResetFilters}>
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No destinations match these filters"
          description="Try raising your estimated budget ceiling, choosing a different travel month, or clearing your search keywords."
          action={
            <Button variant="outline" size="sm" onClick={handleResetFilters}>
              Show all {catalogCount} destinations
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((dest) => (
              <DestinationCard
                key={dest.id}
                dest={dest}
                isSaved={savedSlugs.includes(dest.slug)}
                isSynced={isSynced}
                onToggleSave={(slug) => void toggleSaved(slug, dest.id, dest)}
              />
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 ? (
            <nav
              aria-label="Destinations pagination"
              className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-6"
            >
              <Button
                variant="outline"
                size="sm"
                disabled={urlPage <= 1}
                onClick={() =>
                  updateUrlParams({ page: urlPage - 1 }, { scrollToResults: true })
                }
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Previous</span>
              </Button>

              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {pageButtons.map((entry, idx) =>
                  entry === "ellipsis" ? (
                    <span
                      key={`ellipsis-${idx}`}
                      className="px-2 text-xs text-ink-muted select-none"
                      aria-hidden="true"
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={entry}
                      type="button"
                      aria-label={`Page ${entry}`}
                      aria-current={entry === urlPage ? "page" : undefined}
                      onClick={() =>
                        updateUrlParams({ page: entry }, { scrollToResults: true })
                      }
                      className={cn(
                        "rf-focus inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2.5 text-xs tabular-nums transition-colors cursor-pointer",
                        entry === urlPage
                          ? "bg-brand font-semibold text-brand-fg"
                          : "border border-border-subtle bg-surface font-medium text-ink hover:border-border-strong hover:bg-muted-surface"
                      )}
                    >
                      {entry}
                    </button>
                  )
                )}
              </div>

              <Button
                variant="outline"
                size="sm"
                disabled={urlPage >= totalPages}
                onClick={() =>
                  updateUrlParams({ page: urlPage + 1 }, { scrollToResults: true })
                }
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
