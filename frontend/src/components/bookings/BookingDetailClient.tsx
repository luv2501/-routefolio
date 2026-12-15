"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Compass,
  CreditCard,
  Info,
  RotateCcw,
  ShieldCheck,
  TrainFront,
  User,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  Badge,
  Button,
  buttonClasses,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ErrorState,
  Input,
  LoadingState,
} from "@/components/ui";
import { formatInrFromPaise } from "@/lib/auth/types";
import {
  cancelBookingBff,
  formatBookingItemTitle,
  getBookingByIdBff,
  type BookingDto,
  type BookingStatus,
  type CancelBookingResult,
} from "@/lib/bookings-api";
import { getOwnedTripByIdBff, type SavedTripDetail } from "@/lib/trips-api";

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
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

export function BookingDetailClient({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const { user, isLoading: authLoading, error: authError, refreshAuth } = useAuth();

  const [booking, setBooking] = useState<BookingDto | null>(null);
  const [linkedTrip, setLinkedTrip] = useState<SavedTripDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [refundBanner, setRefundBanner] = useState<
    CancelBookingResult["simulatedRefund"] | null
  >(null);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const expirySyncRef = useRef(false);

  const returnPath = `/bookings/${encodeURIComponent(bookingId)}`;

  useEffect(() => {
    if (!authLoading && !user && !authError) {
      router.replace(`/login?returnTo=${encodeURIComponent(returnPath)}`);
    }
  }, [authLoading, user, authError, router, returnPath]);

  useEffect(() => {
    if (!user) return;

    const controller = new AbortController();
    let active = true;

    async function loadDetail() {
      setLoading(true);
      setError(null);
      try {
        const fetched = await getBookingByIdBff(bookingId, controller.signal);
        if (!active) return;
        setBooking(fetched);

        if (fetched.tripId) {
          getOwnedTripByIdBff(fetched.tripId, controller.signal)
            .then((trip) => {
              if (active) setLinkedTrip(trip);
            })
            .catch(() => {});
        }
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Could not load booking details.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDetail();
    return () => {
      active = false;
      controller.abort();
    };
  }, [user, bookingId]);

  const remainingSeconds =
    booking?.status === "HELD" && booking.holdExpiresAt
      ? Math.max(
          0,
          Math.floor((new Date(booking.holdExpiresAt).getTime() - nowMs) / 1000)
        )
      : null;

  useEffect(() => {
    if (!booking || booking.status !== "HELD" || !booking.holdExpiresAt) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [booking]);

  useEffect(() => {
    if (
      booking?.status === "HELD" &&
      remainingSeconds !== null &&
      remainingSeconds <= 0 &&
      !expirySyncRef.current
    ) {
      expirySyncRef.current = true;
      void getBookingByIdBff(booking.id)
        .then((fresh) => setBooking(fresh))
        .catch(() => {
          setBooking((prev) => (prev ? { ...prev, status: "EXPIRED" } : prev));
        });
    }
  }, [booking, remainingSeconds]);

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;

    setCancelBusy(true);
    setCancelError(null);
    try {
      const result = await cancelBookingBff(booking.id, cancelReason.trim() || undefined);
      setBooking(result.booking);
      setRefundBanner(result.simulatedRefund);
      setCancelDialogOpen(false);
      setCancelReason("");
    } catch (err) {
      setCancelError(
        err instanceof Error ? err.message : "Could not cancel this booking."
      );
    } finally {
      setCancelBusy(false);
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <LoadingState title="Checking your session..." />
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
              href={`/login?returnTo=${encodeURIComponent(returnPath)}`}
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
          Redirecting to sign in before opening your booking receipt...
        </p>
        <Link
          href={`/login?returnTo=${encodeURIComponent(returnPath)}`}
          className={buttonClasses({ variant: "primary", size: "sm" })}
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <LoadingState title="Loading simulated booking receipt..." />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <ErrorState
          title="Booking not found"
          message={error ?? "This booking could not be loaded."}
          action={
            <Link
              href="/bookings"
              className={buttonClasses({ variant: "primary", size: "sm" })}
            >
              Back to My Bookings
            </Link>
          }
        />
      </div>
    );
  }

  const effectiveStatus: BookingStatus =
    booking.status === "HELD" && remainingSeconds !== null && remainingSeconds <= 0
      ? "EXPIRED"
      : booking.status;

  const succeededOrder = booking.paymentOrders?.find((o) => o.status === "SUCCEEDED");
  const isRefunded =
    effectiveStatus === "CANCELLED" &&
    (Boolean(refundBanner?.refunded) || Boolean(succeededOrder));
  const refundAmount =
    refundBanner?.amountPaise ?? succeededOrder?.amountPaise ?? booking.totalPaise;
  const refundOrderRef = refundBanner?.orderRef ?? succeededOrder?.orderRef ?? null;

  const canPay =
    effectiveStatus === "HELD" && (remainingSeconds === null || remainingSeconds > 0);
  const canCancel = effectiveStatus === "HELD" || effectiveStatus === "CONFIRMED";

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <div>
        <Link
          href="/bookings"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to My Bookings</span>
        </Link>
      </div>

      {/* Preview Receipt Disclosure */}
      <div className="rounded-xl border border-warning/40 bg-warning-bg p-4 flex items-start gap-3">
        <Info className="h-5 w-5 text-warning shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-sm font-bold text-ink">
            Reservation Receipt &amp; Summary — No Real Charges
          </p>
          <p className="text-xs text-ink-muted">
            This preview receipt records your reservation details and calculated INR
            totals. No real tickets, hotel confirmations, or bank charges exist.
          </p>
        </div>
      </div>

      {/* Header & Contextual Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded border border-border-subtle bg-muted-surface px-2.5 py-1 font-mono text-sm font-bold text-ink">
              {booking.bookingRef}
            </span>
            <Badge variant={statusBadgeVariant(effectiveStatus)}>{effectiveStatus}</Badge>
            {isRefunded ? (
              <Badge variant="neutral" icon={<RotateCcw className="h-3 w-3" />}>
                Simulated Refund Issued
              </Badge>
            ) : null}
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Booking Receipt &amp; Summary
          </h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1">
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lead Traveler: {booking.leadTravelerName}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Created {formatDateTime(booking.createdAt)}</span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canPay ? (
            <Link
              href={`/bookings/${encodeURIComponent(booking.id)}/pay`}
              className={buttonClasses({ variant: "primary", size: "md" })}
            >
              <span>Complete Payment</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : null}

          {canCancel ? (
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => {
                setCancelError(null);
                setCancelDialogOpen(true);
              }}
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              <span>Cancel Booking</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Live Hold Countdown or Refund Status Callouts */}
      {canPay && remainingSeconds !== null ? (
        <Card className="border-brand/40 bg-sage/50">
          <CardContent className="flex items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-2.5 text-sm text-ink">
              <Clock className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
              <span>
                Your 15-minute simulated hold is active. Complete simulated payment before
                expiry.
              </span>
            </div>
            <span className="font-mono text-base font-bold text-ink tabular-nums shrink-0">
              {formatCountdown(remainingSeconds)}
            </span>
          </CardContent>
        </Card>
      ) : null}

      {isRefunded ? (
        <Card className="border-border-strong bg-muted-surface">
          <CardContent className="flex items-start gap-3 p-4">
            <CheckCircle2
              className="h-5 w-5 text-brand shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="text-sm font-bold text-ink">
                Simulated Refund Recorded · {formatInrFromPaise(refundAmount)}
              </p>
              <p className="text-xs text-ink-muted">
                {refundBanner?.note ??
                  "Simulated refund logged cleanly for your cancelled preview payment."}
                {refundOrderRef ? ` (Payment Order ${refundOrderRef})` : ""}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Line Items + Linked Trip + Payment Orders */}
        <div className="space-y-5 lg:col-span-7">
          {booking.tripId ? (
            <Card>
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <Compass
                    className="h-4 w-4 text-brand shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-ink">
                      {linkedTrip ? linkedTrip.title : "Linked Saved Trip"}
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      {linkedTrip
                        ? `${linkedTrip.destination.name} · ${linkedTrip.startDate.slice(
                            0,
                            10
                          )} to ${linkedTrip.endDate.slice(0, 10)} (${linkedTrip.travelersCount} travelers)`
                        : "Open the associated trip plan & interactive map"}
                    </div>
                  </div>
                </div>
                <Link
                  href={`/trips/${encodeURIComponent(booking.tripId)}`}
                  className={buttonClasses({ variant: "outline", size: "sm" })}
                >
                  Open Saved Trip →
                </Link>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Itemized Stay &amp; Transit</CardTitle>
              <CardDescription>
                Exact quantities and per-unit rates snapped on hold creation.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {booking.items.map((item) => {
                const Icon = item.itemType === "HOTEL" ? Building2 : TrainFront;
                return (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 rounded-lg border border-border-subtle bg-muted-surface p-3.5"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <Icon
                        className="h-4 w-4 text-brand shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-semibold text-ink break-words">
                          {formatBookingItemTitle(item.titleSnapshot)}
                        </p>
                        <p className="text-[11px] text-ink-muted tabular-nums">
                          {item.quantity} × {formatInrFromPaise(item.unitPricePaise)}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-ink tabular-nums shrink-0">
                      {formatInrFromPaise(item.lineTotalPaise)}
                    </span>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Payment Order History</CardTitle>
              <CardDescription>
                Simulated payment attempts and refund status tied to {booking.bookingRef}.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {!booking.paymentOrders || booking.paymentOrders.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  No simulated payment attempts initiated yet.
                </p>
              ) : (
                booking.paymentOrders.map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-2.5">
                      <CreditCard
                        className="h-4 w-4 text-brand shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-ink">
                            {order.orderRef}
                          </span>
                          <Badge
                            variant={
                              order.status === "SUCCEEDED"
                                ? "success"
                                : order.status === "FAILED" ||
                                    order.status === "CANCELLED"
                                  ? "warning"
                                  : "sage"
                            }
                          >
                            {order.status}
                          </Badge>
                          {effectiveStatus === "CANCELLED" &&
                          order.status === "SUCCEEDED" ? (
                            <Badge variant="neutral">Refund Simulated</Badge>
                          ) : null}
                        </div>
                        <p className="text-[11px] text-ink-muted">
                          Method: {order.mockMethod} · Updated{" "}
                          {formatDateTime(order.updatedAt)}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-ink tabular-nums">
                      {formatInrFromPaise(order.amountPaise)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Totals Summary */}
        <div className="lg:col-span-5 lg:sticky lg:top-20">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Price Breakdown</CardTitle>
              <CardDescription>
                Server-calculated INR amounts from integer paise.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm tabular-nums">
              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-muted">Stay subtotal</span>
                <span className="font-medium text-ink">
                  {formatInrFromPaise(booking.staySubtotalPaise)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-muted">Transport subtotal</span>
                <span className="font-medium text-ink">
                  {formatInrFromPaise(booking.transportSubtotalPaise)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-muted">Simulated taxes &amp; fees</span>
                <span className="font-medium text-ink">
                  {formatInrFromPaise(booking.simulatedTaxPaise)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-border-subtle pt-3 text-base font-bold text-ink">
                <span>Total (Simulated)</span>
                <span>{formatInrFromPaise(booking.totalPaise)}</span>
              </div>
              <div className="rounded-md border border-border-subtle bg-surface p-3 text-[11px] text-ink-muted flex items-start gap-2">
                <ShieldCheck
                  className="h-4 w-4 text-brand shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  Preview reservation record ({booking.bookingRef}) · No real charges.
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Cancel Booking Confirmation Dialog */}
      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel Simulated Booking?</DialogTitle>
            <DialogDescription>
              {effectiveStatus === "CONFIRMED"
                ? `Cancelling ${booking.bookingRef} will transition the booking to CANCELLED and log a simulated refund for ${formatInrFromPaise(
                    booking.totalPaise
                  )}.`
                : `Cancelling ${booking.bookingRef} will release your 15-minute simulated hold immediately.`}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmCancel} className="mt-4 space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink">
                Cancellation Reason (Optional)
              </span>
              <Input
                maxLength={200}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g., Changed dates or testing refund workflow"
              />
            </label>

            {cancelError ? (
              <div className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
                {cancelError}
              </div>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={cancelBusy}
                onClick={() => setCancelDialogOpen(false)}
              >
                Keep Booking
              </Button>
              <Button
                type="submit"
                variant="danger"
                size="sm"
                isLoading={cancelBusy}
                loadingText="Cancelling..."
              >
                Confirm Cancellation
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
