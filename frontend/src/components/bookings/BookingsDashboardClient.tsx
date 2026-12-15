"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Clock,
  Info,
  ReceiptText,
  TrainFront,
  User,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  Badge,
  buttonClasses,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui";
import { formatInrFromPaise } from "@/lib/auth/types";
import {
  formatBookingItemTitle,
  listBookingsBff,
  type BookingDto,
  type BookingStatus,
} from "@/lib/bookings-api";
import { cn } from "@/lib/utils";

type BookingFilterTab = "ALL" | "UPCOMING" | "CONFIRMED" | "PAST";

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatReadableDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getEffectiveStatus(booking: BookingDto, nowMs: number): BookingStatus {
  if (
    booking.status === "HELD" &&
    booking.holdExpiresAt &&
    new Date(booking.holdExpiresAt).getTime() <= nowMs
  ) {
    return "EXPIRED";
  }
  return booking.status;
}

function statusBadgeVariant(
  status: BookingStatus
): "success" | "sage" | "warning" | "neutral" {
  switch (status) {
    case "CONFIRMED":
      return "success";
    case "HELD":
      return "sage";
    case "EXPIRED":
    case "CANCELLED":
      return "warning";
    case "DRAFT":
    default:
      return "neutral";
  }
}

export function BookingsDashboardClient() {
  const router = useRouter();
  const { user, isLoading: authLoading, error: authError, refreshAuth } = useAuth();

  const [bookings, setBookings] = useState<BookingDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<BookingFilterTab>("ALL");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const expiryRefreshDoneRef = useRef(false);

  useEffect(() => {
    if (!authLoading && !user && !authError) {
      router.replace("/login?returnTo=%2Fbookings");
    }
  }, [authLoading, user, authError, router]);

  useEffect(() => {
    if (!user) return;

    const controller = new AbortController();
    let active = true;

    async function loadBookings() {
      setLoading(true);
      setError(null);
      try {
        const list = await listBookingsBff(controller.signal);
        if (!active) return;
        setBookings(list);
        expiryRefreshDoneRef.current = false;
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Could not load your simulated bookings."
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadBookings();
    return () => {
      active = false;
      controller.abort();
    };
  }, [user, reloadNonce]);

  const hasActiveHold = useMemo(
    () => bookings.some((b) => b.status === "HELD" && Boolean(b.holdExpiresAt)),
    [bookings]
  );

  useEffect(() => {
    if (!hasActiveHold) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [hasActiveHold]);

  useEffect(() => {
    const needsSync = bookings.some(
      (b) =>
        b.status === "HELD" &&
        b.holdExpiresAt &&
        new Date(b.holdExpiresAt).getTime() <= nowMs
    );
    if (needsSync && !expiryRefreshDoneRef.current) {
      expiryRefreshDoneRef.current = true;
      void listBookingsBff()
        .then((fresh) => setBookings(fresh))
        .catch(() => {});
    }
  }, [bookings, nowMs]);

  const counts = useMemo(() => {
    let upcoming = 0;
    let confirmed = 0;
    let past = 0;
    for (const b of bookings) {
      const eff = getEffectiveStatus(b, nowMs);
      if (eff === "HELD" || eff === "CONFIRMED") upcoming += 1;
      if (eff === "CONFIRMED") confirmed += 1;
      if (eff === "CANCELLED" || eff === "EXPIRED") past += 1;
    }
    return {
      ALL: bookings.length,
      UPCOMING: upcoming,
      CONFIRMED: confirmed,
      PAST: past,
    };
  }, [bookings, nowMs]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const eff = getEffectiveStatus(b, nowMs);
      if (activeTab === "UPCOMING") return eff === "HELD" || eff === "CONFIRMED";
      if (activeTab === "CONFIRMED") return eff === "CONFIRMED";
      if (activeTab === "PAST") return eff === "CANCELLED" || eff === "EXPIRED";
      return true;
    });
  }, [bookings, activeTab, nowMs]);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <LoadingState title="Checking your Routefolio session..." />
      </div>
    );
  }

  if (authError) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <ErrorState
          title="Could not verify your session"
          message={authError}
          onRetry={() => void refreshAuth()}
          action={
            <Link
              href="/login?returnTo=%2Fbookings"
              className={buttonClasses({ variant: "primary", size: "sm" })}
            >
              Sign In
            </Link>
          }
        />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center space-y-4">
        <p className="text-sm text-ink-muted">
          Redirecting to sign in before viewing your bookings...
        </p>
        <Link
          href="/login?returnTo=%2Fbookings"
          className={buttonClasses({ variant: "primary", size: "sm" })}
        >
          Sign In
        </Link>
      </div>
    );
  }

  const tabs: Array<{ id: BookingFilterTab; label: string; count: number }> = [
    { id: "ALL", label: "All", count: counts.ALL },
    { id: "UPCOMING", label: "Upcoming & Held", count: counts.UPCOMING },
    { id: "CONFIRMED", label: "Confirmed", count: counts.CONFIRMED },
    { id: "PAST", label: "Cancelled & Expired", count: counts.PAST },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Badge variant="warning" icon={<Info className="h-3.5 w-3.5" />}>
            Instant Trip Reservations · ₹0 Real Charges
          </Badge>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            My Bookings
          </h1>
          <p className="max-w-2xl text-sm text-ink-muted">
            Track 15-minute holds, complete simulated payments, download reference receipts,
            or cancel test reservations.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/discover"
            className={buttonClasses({ variant: "primary", size: "sm" })}
          >
            Browse Stays &amp; Transport
          </Link>
          <Link
            href="/plan"
            className={buttonClasses({ variant: "outline", size: "sm" })}
          >
            Plan a Trip
          </Link>
        </div>
      </div>

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter bookings by status"
        className="flex flex-wrap gap-2 border-b border-border-subtle pb-3"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "rf-focus inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                active
                  ? "border-brand bg-brand text-brand-fg"
                  : "border-border-subtle bg-surface text-ink-muted hover:border-border-strong hover:text-ink"
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                  active ? "bg-surface/20 text-brand-fg" : "bg-muted-surface text-ink-muted"
                )}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      {loading ? (
        <LoadingState title="Loading your simulated bookings..." />
      ) : error ? (
        <ErrorState
          title="Could not load bookings"
          message={error}
          onRetry={() => setReloadNonce((n) => n + 1)}
        />
      ) : bookings.length === 0 ? (
        <EmptyState
          title="No reservations yet"
          description="Select a stay or intercity corridor in Discovery, or build a trip plan first to reserve a 15-minute hold."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link
                href="/discover"
                className={buttonClasses({ variant: "primary", size: "sm" })}
              >
                Explore Discovery
              </Link>
              <Link
                href="/plan"
                className={buttonClasses({ variant: "outline", size: "sm" })}
              >
                Open AI Planner
              </Link>
            </div>
          }
        />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          title="No bookings match this filter"
          description="Try switching tabs above or create a new simulated booking from Discovery."
          action={
            <Link
              href="/discover"
              className={buttonClasses({ variant: "outline", size: "sm" })}
            >
              Browse Discovery
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4">
          {filteredBookings.map((booking) => {
            const effStatus = getEffectiveStatus(booking, nowMs);
            const hotelItem = booking.items.find((i) => i.itemType === "HOTEL");
            const transportItem = booking.items.find((i) => i.itemType === "TRANSPORT");
            const remainingSeconds =
              effStatus === "HELD" && booking.holdExpiresAt
                ? Math.max(
                    0,
                    Math.floor(
                      (new Date(booking.holdExpiresAt).getTime() - nowMs) / 1000
                    )
                  )
                : null;
            const latestOrder = booking.paymentOrders?.[0] ?? null;
            const hasPaidRefund =
              effStatus === "CANCELLED" &&
              booking.paymentOrders?.some((o) => o.status === "SUCCEEDED");

            return (
              <Card key={booking.id}>
                <CardHeader className="pb-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border border-border-subtle bg-muted-surface px-2 py-0.5 font-mono text-xs font-bold text-ink">
                          {booking.bookingRef}
                        </span>
                        <Badge variant={statusBadgeVariant(effStatus)}>
                          {effStatus}
                        </Badge>
                        {hasPaidRefund ? (
                          <Badge variant="neutral">Simulated Refund Recorded</Badge>
                        ) : null}
                        {latestOrder ? (
                          <span className="text-[11px] font-mono text-ink-muted">
                            {latestOrder.orderRef}
                          </span>
                        ) : null}
                      </div>
                      <CardTitle className="text-base break-words">
                        {hotelItem
                          ? formatBookingItemTitle(hotelItem.titleSnapshot)
                          : transportItem
                            ? formatBookingItemTitle(transportItem.titleSnapshot)
                            : "Travel Reservation"}
                      </CardTitle>
                      <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        <span className="inline-flex items-center gap-1">
                          <User className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{booking.leadTravelerName}</span>
                        </span>
                        {transportItem ? (
                          <span>
                            {transportItem.quantity}{" "}
                            {transportItem.quantity === 1 ? "traveler" : "travelers"}
                          </span>
                        ) : null}
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Created {formatReadableDate(booking.createdAt)}</span>
                        </span>
                      </CardDescription>
                    </div>

                    <div className="flex flex-col items-start sm:items-end gap-1 shrink-0 tabular-nums">
                      <span className="text-xs text-ink-muted">Total (Simulated)</span>
                      <span className="font-display text-xl font-bold text-ink">
                        {formatInrFromPaise(booking.totalPaise)}
                      </span>
                      {remainingSeconds !== null && remainingSeconds > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded bg-sage px-2 py-0.5 text-[11px] font-semibold text-sage-fg">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          <span>Expires in {formatCountdown(remainingSeconds)}</span>
                        </span>
                      ) : null}
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 pt-0">
                  <div className="grid gap-2 sm:grid-cols-2">
                    {hotelItem ? (
                      <div className="flex min-w-0 items-start justify-between gap-2 rounded-lg border border-border-subtle bg-muted-surface px-3 py-2 text-xs">
                        <span className="flex min-w-0 items-start gap-2 text-ink-muted">
                          <Building2
                            className="h-3.5 w-3.5 text-brand shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span className="text-ink break-words">
                            {formatBookingItemTitle(hotelItem.titleSnapshot)}
                          </span>
                        </span>
                        <span className="font-semibold text-ink tabular-nums shrink-0">
                          {formatInrFromPaise(hotelItem.lineTotalPaise)}
                        </span>
                      </div>
                    ) : null}

                    {transportItem ? (
                      <div className="flex min-w-0 items-start justify-between gap-2 rounded-lg border border-border-subtle bg-muted-surface px-3 py-2 text-xs">
                        <span className="flex min-w-0 items-start gap-2 text-ink-muted">
                          <TrainFront
                            className="h-3.5 w-3.5 text-brand shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span className="text-ink break-words">
                            {formatBookingItemTitle(transportItem.titleSnapshot)}
                          </span>
                        </span>
                        <span className="font-semibold text-ink tabular-nums shrink-0">
                          {formatInrFromPaise(transportItem.lineTotalPaise)}
                        </span>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
                    <div>
                      {booking.tripId ? (
                        <Link
                          href={`/trips/${encodeURIComponent(booking.tripId)}`}
                          className="text-xs font-semibold text-brand hover:underline"
                        >
                          Open Linked Saved Trip →
                        </Link>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {effStatus === "HELD" &&
                      remainingSeconds !== null &&
                      remainingSeconds > 0 ? (
                        <Link
                          href={`/bookings/${encodeURIComponent(booking.id)}/pay`}
                          className={buttonClasses({ variant: "primary", size: "sm" })}
                        >
                          <span>Complete Payment</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      ) : null}

                      <Link
                        href={`/bookings/${encodeURIComponent(booking.id)}`}
                        className={buttonClasses({
                          variant: effStatus === "HELD" ? "outline" : "primary",
                          size: "sm",
                        })}
                      >
                        <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View Receipt &amp; Details</span>
                      </Link>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
