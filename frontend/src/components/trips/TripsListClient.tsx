"use client";

import * as React from "react";
import Link from "next/link";
import {
  Calendar,
  Check,
  Compass,
  Copy,
  Edit3,
  ExternalLink,
  Share2,
  Trash2,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { DestinationPhoto } from "@/components/destinations/DestinationPhoto";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  ErrorState,
  Eyebrow,
  Field,
  Skeleton,
  buttonClasses,
} from "@/components/ui";
import { formatInrFromPaise } from "@/lib/auth/types";
import { formatNaturalDateRange } from "@/lib/planner-dates";
import {
  type SavedTripSummary,
  createTripShareBff,
  deleteOwnedTripBff,
  listOwnedTripsBff,
  revokeTripShareBff,
  updateOwnedTripBff,
} from "@/lib/trips-api";
import { cn } from "@/lib/utils";

type TripFilter = "ALL" | "DESTINATION_FIRST" | "BUDGET_FIRST" | "SHARED";

export function TripsListClient() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [trips, setTrips] = React.useState<SavedTripSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<TripFilter>("ALL");
  const [reloadNonce, setReloadNonce] = React.useState(0);

  // Rename dialog state
  const [renameTarget, setRenameTarget] = React.useState<SavedTripSummary | null>(null);
  const [renameTitle, setRenameTitle] = React.useState("");
  const [renameBusy, setRenameBusy] = React.useState(false);

  // Share dialog state
  const [shareTarget, setShareTarget] = React.useState<SavedTripSummary | null>(null);
  const [shareToken, setShareToken] = React.useState<string | null>(null);
  const [shareBusy, setShareBusy] = React.useState(false);
  const [copiedShare, setCopiedShare] = React.useState(false);

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = React.useState<SavedTripSummary | null>(null);
  const [deleteBusy, setDeleteBusy] = React.useState(false);

  const [actionFeedback, setActionFeedback] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function load() {
      try {
        const list = await listOwnedTripsBff(controller.signal);
        if (!active) return;
        setTrips(list);
        setError(null);
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        setError(err instanceof Error ? err.message : "Could not load saved trips.");
      } finally {
        if (active) setLoading(false);
      }
    }

    if (userId) {
      void load();
    }
    return () => {
      active = false;
      controller.abort();
    };
  }, [userId, reloadNonce]);

  const filteredTrips = React.useMemo(() => {
    switch (filter) {
      case "DESTINATION_FIRST":
        return trips.filter((t) => t.planningMode === "DESTINATION_FIRST");
      case "BUDGET_FIRST":
        return trips.filter((t) => t.planningMode === "BUDGET_FIRST");
      case "SHARED":
        return trips.filter((t) => Boolean(t.activeShareToken));
      case "ALL":
      default:
        return trips;
    }
  }, [filter, trips]);

  async function handleConfirmRename(e: React.FormEvent) {
    e.preventDefault();
    if (!renameTarget) return;
    const trimmed = renameTitle.trim();
    if (!trimmed) return;
    setRenameBusy(true);
    setActionError(null);
    try {
      const updated = await updateOwnedTripBff(renameTarget.id, { title: trimmed });
      setTrips((prev) =>
        prev.map((item) =>
          item.id === updated.id ? { ...item, title: updated.title } : item
        )
      );
      setActionFeedback(`Renamed trip plan to "${updated.title}".`);
      setRenameTarget(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not rename trip.");
    } finally {
      setRenameBusy(false);
    }
  }

  async function handleOpenShareDialog(trip: SavedTripSummary) {
    setShareTarget(trip);
    setShareToken(trip.activeShareToken);
    setCopiedShare(false);
    setActionError(null);

    if (!trip.activeShareToken) {
      setShareBusy(true);
      try {
        const res = await createTripShareBff(trip.id);
        setShareToken(res.shareToken);
        setTrips((prev) =>
          prev.map((item) =>
            item.id === trip.id ? { ...item, activeShareToken: res.shareToken } : item
          )
        );
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : "Could not create share link."
        );
      } finally {
        setShareBusy(false);
      }
    }
  }

  async function handleRevokeShare() {
    if (!shareTarget) return;
    setShareBusy(true);
    setActionError(null);
    try {
      await revokeTripShareBff(shareTarget.id);
      setShareToken(null);
      setTrips((prev) =>
        prev.map((item) =>
          item.id === shareTarget.id ? { ...item, activeShareToken: null } : item
        )
      );
      setActionFeedback(`Revoked shared link for "${shareTarget.title}".`);
      setShareTarget(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not revoke share link.");
    } finally {
      setShareBusy(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setActionError(null);
    try {
      await deleteOwnedTripBff(deleteTarget.id);
      setTrips((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setActionFeedback(`Deleted "${deleteTarget.title}".`);
      setDeleteTarget(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not delete trip.");
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Eyebrow>YOUR WORKSPACE</Eyebrow>
            {user?.isDemo ? <Badge variant="sage">Demo Session</Badge> : null}
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-hero-heading">
            My Trips
          </h1>
          <p className="max-w-2xl text-xs sm:text-sm leading-relaxed text-ink-muted">
            {user?.isDemo
              ? "Your saved plans stay isolated inside this demo session. Reopen to edit stops, rename, or share."
              : "Reopen any saved trip plan to customize stops, update travelers, review suggestions, or share privately."}
          </p>
        </div>

        <Link href="/plan" className={buttonClasses({ variant: "primary", size: "md" })}>
          <Compass className="h-4 w-4" aria-hidden="true" />
          <span>Plan New Trip</span>
        </Link>
      </header>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter trips">
          {(
            [
              { id: "ALL", label: "All Trips" },
              { id: "DESTINATION_FIRST", label: "By Destination" },
              { id: "BUDGET_FIRST", label: "By Budget" },
              { id: "SHARED", label: "Shared Links" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={cn(
                "rf-focus rounded-full border px-3.5 py-1.5 text-xs transition-colors cursor-pointer",
                filter === tab.id
                  ? "border-transparent bg-brand font-semibold text-brand-fg"
                  : "border-border-subtle bg-surface font-medium text-ink-muted hover:border-border-strong hover:text-ink"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-ink-muted tabular-nums">
          {filteredTrips.length} trip{filteredTrips.length === 1 ? "" : "s"}
        </span>
      </div>

      {actionFeedback ? (
        <div
          role="status"
          className="rounded-md border border-success/35 bg-success-bg px-4 py-2.5 text-xs font-medium text-success"
        >
          {actionFeedback}
        </div>
      ) : null}

      {actionError ? (
        <ErrorState
          variant="inline"
          title="Could not update trip"
          message={actionError}
        />
      ) : null}

      {loading ? (
        <div
          className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
          role="status"
          aria-label="Loading your saved trips"
        >
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-80 w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load My Trips"
          message={error}
          onRetry={() => {
            setLoading(true);
            setReloadNonce((n) => n + 1);
          }}
        />
      ) : filteredTrips.length === 0 ? (
        <EmptyState
          icon={<Compass className="h-5 w-5" />}
          title={
            filter === "ALL" ? "No saved trip plans yet" : "No trips match this filter"
          }
          description={
            filter === "ALL"
              ? "Build your first day-by-day Indian trip plan and save it here to edit stops, rename, or share with companions."
              : "Switch back to All Trips or start a new plan."
          }
          action={
            filter === "ALL" ? (
              <Link
                href="/plan"
                className={buttonClasses({ variant: "primary", size: "md" })}
              >
                Plan your next adventure →
              </Link>
            ) : (
              <Button type="button" variant="outline" onClick={() => setFilter("ALL")}>
                Show all trips
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredTrips.map((trip) => (
            <Card key={trip.id} className="flex flex-col overflow-hidden p-0">
              <Link
                href={`/trips/${trip.id}`}
                className="relative aspect-[4/3] w-full overflow-hidden bg-muted-surface block"
              >
                <DestinationPhoto
                  src={trip.destination.imageUrl}
                  alt={`${trip.destination.name}, ${trip.destination.state}`}
                  name={trip.destination.name}
                  state={trip.destination.state}
                  sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
                />
                <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                  {trip.activeShareToken ? (
                    <Badge variant="sage">Shared link active</Badge>
                  ) : null}
                  {trip.hasPendingSuggestion ? (
                    <Badge variant="warning">Suggested edit waiting</Badge>
                  ) : null}
                </div>
              </Link>

              <CardContent className="flex flex-1 flex-col justify-between gap-4 p-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-medium text-ink-muted">
                    <span className="text-terracotta font-semibold">
                      {trip.destination.name}
                    </span>
                    <span>{trip.destination.state}</span>
                  </div>

                  <Link href={`/trips/${trip.id}`} className="block group">
                    <h2 className="font-display text-lg font-bold text-ink group-hover:text-brand transition-colors line-clamp-1">
                      {trip.title}
                    </h2>
                  </Link>

                  <div className="space-y-1 text-xs text-ink-muted tabular-nums">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {formatNaturalDateRange(trip.startDate, trip.endDate)} ·{" "}
                        {trip.nights} nights
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        From {trip.originCity} · {trip.travelersCount} travelers ·{" "}
                        {trip.stopCount} stops
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 border-t border-border-subtle pt-3">
                  <div className="flex items-baseline justify-between text-xs tabular-nums">
                    <span className="text-ink-muted">Est. Stay &amp; Travel</span>
                    <span className="font-bold text-ink">
                      {formatInrFromPaise(trip.estStayTravelPaise)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/trips/${trip.id}`}
                      className={buttonClasses({
                        variant: "primary",
                        size: "sm",
                        className: "flex-1",
                      })}
                    >
                      Open Trip Plan
                    </Link>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`Rename ${trip.title}`}
                      onClick={() => {
                        setRenameTarget(trip);
                        setRenameTitle(trip.title);
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`Share ${trip.title}`}
                      onClick={() => void handleOpenShareDialog(trip)}
                    >
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${trip.title}`}
                      className="text-danger"
                      onClick={() => setDeleteTarget(trip)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Rename Trip Dialog */}
      <Dialog
        open={Boolean(renameTarget)}
        onOpenChange={(open) => !open && setRenameTarget(null)}
      >
        <DialogContent>
          <form onSubmit={(e) => void handleConfirmRename(e)} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Rename trip plan</DialogTitle>
              <DialogDescription>
                Give this trip a memorable title in My Trips and shared previews.
              </DialogDescription>
            </DialogHeader>

            <Field label="Trip title" htmlFor="rename-trip-input">
              <input
                id="rename-trip-input"
                type="text"
                maxLength={120}
                value={renameTitle}
                onChange={(e) => setRenameTitle(e.target.value)}
                className="rf-focus h-10 w-full rounded-md border border-border-subtle bg-surface px-3 text-sm text-ink"
              />
            </Field>

            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" size="sm" disabled={renameBusy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={renameTitle.trim().length < 1}
                isLoading={renameBusy}
                loadingText="Saving..."
              >
                Save Name
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Share / Revoke Dialog */}
      <Dialog
        open={Boolean(shareTarget)}
        onOpenChange={(open) => !open && setShareTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Share privacy-safe trip link</DialogTitle>
            <DialogDescription>
              Anyone with this link can view a read-only day-by-day summary. Your email,
              departure city, and account details are never included.
            </DialogDescription>
          </DialogHeader>

          {shareBusy ? (
            <Skeleton className="h-12 w-full" />
          ) : shareToken ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 rounded-md border border-border-subtle bg-muted-surface p-2.5 text-xs">
                <code className="flex-1 truncate text-ink-muted">
                  /trips/share/{shareToken}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const url =
                      typeof window !== "undefined"
                        ? `${window.location.origin}/trips/share/${shareToken}`
                        : `/trips/share/${shareToken}`;
                    void navigator.clipboard?.writeText(url);
                    setCopiedShare(true);
                    window.setTimeout(() => setCopiedShare(false), 2000);
                  }}
                >
                  {copiedShare ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedShare ? "Copied" : "Copy Link"}</span>
                </Button>
              </div>
              <div className="flex items-center justify-between text-xs">
                <Link
                  href={`/trips/share/${shareToken}`}
                  className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
                >
                  <span>Preview shared page</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-danger"
                  onClick={() => void handleRevokeShare()}
                >
                  Revoke Share Link
                </Button>
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" size="sm">
                Done
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete trip plan?</DialogTitle>
            <DialogDescription>
              This permanently removes &ldquo;{deleteTarget?.title}&rdquo; and revokes any
              shared links tied to it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" size="sm" disabled={deleteBusy}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="danger"
              size="sm"
              isLoading={deleteBusy}
              loadingText="Deleting..."
              onClick={() => void handleConfirmDelete()}
            >
              Delete Permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
