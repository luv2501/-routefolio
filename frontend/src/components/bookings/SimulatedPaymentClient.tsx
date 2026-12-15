"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Info,
  Landmark,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wallet,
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
  ErrorState,
  LoadingState,
} from "@/components/ui";
import { formatInrFromPaise } from "@/lib/auth/types";
import {
  createPaymentOrderBff,
  formatBookingItemTitle,
  getBookingByIdBff,
  simulatePaymentBff,
  type BookingDto,
  type MockPaymentMethod,
  type PaymentOrderDto,
  type PaymentSimulationOutcome,
} from "@/lib/bookings-api";
import { cn } from "@/lib/utils";

const PAYMENT_METHODS: Array<{
  id: MockPaymentMethod;
  label: string;
  caption: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "SIM_UPI",
    label: "Simulated UPI",
    caption: "Instant collect approval (no VPA required)",
    icon: Smartphone,
  },
  {
    id: "SIM_CARD",
    label: "Simulated Card",
    caption: "Synthetic 3DS test flow (no card numbers accepted)",
    icon: CreditCard,
  },
  {
    id: "SIM_NETBANKING",
    label: "Simulated NetBanking",
    caption: "Mock Indian bank redirect confirmation",
    icon: Landmark,
  },
  {
    id: "SIM_WALLET",
    label: "Simulated Wallet",
    caption: "Test wallet debit in preview mode",
    icon: Wallet,
  },
];

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function SimulatedPaymentClient({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const { user, isLoading: authLoading, error: authError, refreshAuth } = useAuth();

  const [booking, setBooking] = useState<BookingDto | null>(null);
  const [paymentOrder, setPaymentOrder] = useState<PaymentOrderDto | null>(null);
  const [selectedMethod, setSelectedMethod] = useState<MockPaymentMethod>("SIM_UPI");

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyOutcome, setBusyOutcome] = useState<
    PaymentSimulationOutcome | "RETRY" | null
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<{
    tone: "success" | "danger" | "warning";
    title: string;
    detail: string;
  } | null>(null);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const expirySyncRef = useRef(false);

  const returnPath = `/bookings/${encodeURIComponent(bookingId)}/pay`;

  useEffect(() => {
    if (!authLoading && !user && !authError) {
      router.replace(`/login?returnTo=${encodeURIComponent(returnPath)}`);
    }
  }, [authLoading, user, authError, router, returnPath]);

  useEffect(() => {
    if (!user) return;

    const controller = new AbortController();
    let active = true;

    async function loadPaymentContext() {
      setLoading(true);
      setLoadError(null);

      try {
        const fetchedBooking = await getBookingByIdBff(bookingId, controller.signal);
        if (!active) return;
        setBooking(fetchedBooking);

        const notYetExpired =
          !fetchedBooking.holdExpiresAt ||
          new Date(fetchedBooking.holdExpiresAt).getTime() > Date.now();

        if (fetchedBooking.status === "HELD" && notYetExpired) {
          const orderRes = await createPaymentOrderBff({
            bookingId: fetchedBooking.id,
            mockMethod: "SIM_UPI",
          });
          if (!active) return;
          setPaymentOrder(orderRes.paymentOrder);
          const matchingMethod = PAYMENT_METHODS.find(
            (m) => m.id === orderRes.paymentOrder.mockMethod
          );
          if (matchingMethod) {
            setSelectedMethod(matchingMethod.id);
          }
        }
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : "Could not load simulated payment details for this booking."
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadPaymentContext();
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
    if (!booking || booking.status !== "HELD" || !booking.holdExpiresAt) {
      return;
    }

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

  const handleSimulateOutcome = async (outcome: PaymentSimulationOutcome) => {
    if (!booking || !paymentOrder) return;
    setBusyOutcome(outcome);
    setActionError(null);

    const reasonMap: Record<PaymentSimulationOutcome, string> = {
      SUCCEEDED: `Confirmed via ${selectedMethod} inside Routefolio simulator`,
      FAILED: `Simulated ${selectedMethod} decline for testing retry flow`,
      CANCELLED: `Cancelled ${selectedMethod} attempt before confirmation`,
    };

    try {
      const simRes = await simulatePaymentBff(paymentOrder.id, {
        outcome,
        mockMethod: selectedMethod,
        reason: reasonMap[outcome],
      });

      setPaymentOrder(simRes.paymentOrder);
      const refreshedBooking = await getBookingByIdBff(booking.id);
      setBooking(refreshedBooking);

      if (outcome === "SUCCEEDED") {
        setStatusFeedback({
          tone: "success",
          title: `Booking Confirmed (${simRes.bookingRef})`,
          detail:
            "Simulated payment succeeded. Your synthetic confirmation and receipt are ready.",
        });
      } else if (outcome === "FAILED") {
        setStatusFeedback({
          tone: "danger",
          title: "Simulated Payment Failed",
          detail:
            "No charge was made and your 15-minute booking hold remains active. Retry whenever ready.",
        });
      } else {
        setStatusFeedback({
          tone: "warning",
          title: "Simulated Payment Attempt Cancelled",
          detail:
            "Your booking hold is still preserved if time remains on the countdown.",
        });
      }
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Could not process simulated payment outcome."
      );
      void getBookingByIdBff(booking.id)
        .then((fresh) => setBooking(fresh))
        .catch(() => {});
    } finally {
      setBusyOutcome(null);
    }
  };

  const handleRetryOrder = async () => {
    if (!booking) return;
    setBusyOutcome("RETRY");
    setActionError(null);
    setStatusFeedback(null);

    try {
      const orderRes = await createPaymentOrderBff({
        bookingId: booking.id,
        mockMethod: selectedMethod,
      });
      setPaymentOrder(orderRes.paymentOrder);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Could not start a fresh simulated payment attempt."
      );
      void getBookingByIdBff(booking.id)
        .then((fresh) => setBooking(fresh))
        .catch(() => {});
    } finally {
      setBusyOutcome(null);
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
          Redirecting to sign in before opening simulated payment...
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
        <LoadingState title="Initializing internal payment simulator..." />
      </div>
    );
  }

  if (loadError || !booking) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <ErrorState
          title="Unable to open simulated payment"
          message={loadError ?? "Booking could not be found."}
          action={
            <div className="flex flex-wrap gap-2">
              <Link
                href="/discover"
                className={buttonClasses({ variant: "primary", size: "sm" })}
              >
                Explore Discovery
              </Link>
              <Link
                href="/trips"
                className={buttonClasses({ variant: "outline", size: "sm" })}
              >
                My Trips
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const isExpired =
    booking.status === "EXPIRED" ||
    (booking.status === "HELD" && remainingSeconds !== null && remainingSeconds <= 0);
  const isConfirmed = booking.status === "CONFIRMED";
  const isCancelled = booking.status === "CANCELLED";
  const canSimulateNow =
    booking.status === "HELD" &&
    !isExpired &&
    paymentOrder !== null &&
    (paymentOrder.status === "PENDING" || paymentOrder.status === "INITIATED");
  const canRetryOrder =
    booking.status === "HELD" &&
    !isExpired &&
    (!paymentOrder ||
      paymentOrder.status === "FAILED" ||
      paymentOrder.status === "CANCELLED");

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      {/* Unambiguous Zero-Real-Money Disclosure */}
      <div className="rounded-xl border border-warning/40 bg-warning-bg p-4 flex items-start gap-3">
        <Info className="h-5 w-5 text-warning shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-sm font-bold text-ink">
            Simulated Payment Gateway — No Real Money, Cards, or UPI Credentials
          </p>
          <p className="text-xs text-ink-muted">
            Select a test payment method and choose a deterministic outcome below to test
            Routefolio&apos;s atomic confirmation, retry, cancellation, and refund logic.
            Zero card numbers, CVVs, or UPI IDs are requested or stored.
          </p>
        </div>
      </div>

      {/* Top Reference + Hold Status Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-ink rounded bg-muted-surface px-2.5 py-1 border border-border-subtle">
              {booking.bookingRef}
            </span>
            <Badge
              variant={
                isConfirmed ? "success" : isExpired || isCancelled ? "warning" : "sage"
              }
            >
              {isExpired ? "EXPIRED" : booking.status}
            </Badge>
            {paymentOrder ? (
              <span className="text-xs font-mono text-ink-muted">
                Order {paymentOrder.orderRef} ({paymentOrder.status})
              </span>
            ) : null}
          </div>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Complete Simulated Checkout
          </h1>
          <p className="text-xs text-ink-muted">
            Lead traveler:{" "}
            <span className="font-medium text-ink">{booking.leadTravelerName}</span>
          </p>
        </div>

        {booking.status === "HELD" && !isExpired && remainingSeconds !== null ? (
          <div className="flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-4 py-2.5 tabular-nums shrink-0 self-start sm:self-auto">
            <Clock className="h-4 w-4 text-brand" aria-hidden="true" />
            <div>
              <div className="text-[10px] uppercase tracking-wide text-ink-muted">
                Hold expires in
              </div>
              <div className="text-base font-bold text-ink">
                {formatCountdown(remainingSeconds)}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Explicit Outcome / Terminal Status Feedback */}
      {statusFeedback ? (
        <Card
          className={cn(
            statusFeedback.tone === "success" && "border-success/40 bg-success-bg",
            statusFeedback.tone === "danger" && "border-danger/40 bg-danger-bg",
            statusFeedback.tone === "warning" && "border-warning/40 bg-warning-bg"
          )}
        >
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              {statusFeedback.tone === "success" ? (
                <CheckCircle2
                  className="h-5 w-5 text-brand shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : statusFeedback.tone === "danger" ? (
                <XCircle
                  className="h-5 w-5 text-danger shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="h-5 w-5 text-warning shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              <div>
                <p className="text-sm font-bold text-ink">{statusFeedback.title}</p>
                <p className="text-xs text-ink-muted">{statusFeedback.detail}</p>
              </div>
            </div>
            {isConfirmed ? (
              <Link
                href={`/bookings/${encodeURIComponent(booking.id)}`}
                className={buttonClasses({ variant: "primary", size: "sm" })}
              >
                <span>View Confirmed Booking</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* Pre-existing terminal state guard (when arriving directly on EXPIRED/CANCELLED/CONFIRMED) */}
      {!statusFeedback && (isConfirmed || isExpired || isCancelled) ? (
        <Card className="border-border-strong bg-muted-surface">
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-bold text-ink">
                {isConfirmed
                  ? "This booking is already confirmed"
                  : isExpired
                    ? "This 15-minute booking hold has expired"
                    : "This booking has been cancelled"}
              </p>
              <p className="text-xs text-ink-muted">
                {isConfirmed
                  ? "Duplicate payments are blocked automatically. Open the booking receipt to review details or cancel."
                  : isExpired
                    ? "Expired holds cannot be paid. Start a new selection from Discovery or Checkout."
                    : "Cancelled bookings cannot accept simulated payments."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/bookings/${encodeURIComponent(booking.id)}`}
                className={buttonClasses({ variant: "primary", size: "sm" })}
              >
                View Booking Details
              </Link>
              <Link
                href="/discover"
                className={buttonClasses({ variant: "outline", size: "sm" })}
              >
                Browse Discovery
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Method Selector & Deterministic Outcome Controls */}
        <div className="space-y-5 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Choose Simulated Payment Method</CardTitle>
              <CardDescription>
                Option selector only — zero real credentials requested or transmitted.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {PAYMENT_METHODS.map((method) => {
                const Icon = method.icon;
                const active = selectedMethod === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    disabled={
                      isExpired || isConfirmed || isCancelled || busyOutcome !== null
                    }
                    onClick={() => setSelectedMethod(method.id)}
                    className={cn(
                      "rf-focus flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60",
                      active
                        ? "border-brand bg-sage text-sage-fg"
                        : "border-border-subtle bg-surface hover:border-border-strong"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 mt-0.5",
                        active ? "text-brand" : "text-ink-muted"
                      )}
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-ink">{method.label}</div>
                      <div className="text-[11px] leading-snug text-ink-muted">
                        {method.caption}
                      </div>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Deterministic Outcome Controls</CardTitle>
              <CardDescription>
                Test how your booking and payment statuses update under each simulated
                outcome.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {actionError ? (
                <div className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
                  {actionError}
                </div>
              ) : null}

              {canSimulateNow ? (
                <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    isLoading={busyOutcome === "SUCCEEDED"}
                    loadingText="Confirming..."
                    disabled={busyOutcome !== null}
                    onClick={() => void handleSimulateOutcome("SUCCEEDED")}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Simulate Payment Success</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    isLoading={busyOutcome === "FAILED"}
                    loadingText="Simulating Failure..."
                    disabled={busyOutcome !== null}
                    onClick={() => void handleSimulateOutcome("FAILED")}
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Simulate Payment Failure</span>
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="md"
                    isLoading={busyOutcome === "CANCELLED"}
                    loadingText="Cancelling Attempt..."
                    disabled={busyOutcome !== null}
                    onClick={() => void handleSimulateOutcome("CANCELLED")}
                  >
                    <span>Cancel Payment</span>
                  </Button>
                </div>
              ) : canRetryOrder ? (
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    isLoading={busyOutcome === "RETRY"}
                    loadingText="Creating New Attempt..."
                    disabled={busyOutcome !== null}
                    onClick={() => void handleRetryOrder()}
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>Retry Simulated Payment</span>
                  </Button>
                  <Link
                    href={
                      booking.tripId
                        ? `/bookings/checkout?tripId=${encodeURIComponent(booking.tripId)}`
                        : "/bookings/checkout"
                    }
                    className={buttonClasses({ variant: "outline", size: "sm" })}
                  >
                    Back to Checkout
                  </Link>
                  <Link
                    href={`/bookings/${encodeURIComponent(booking.id)}`}
                    className={buttonClasses({ variant: "ghost", size: "sm" })}
                  >
                    View Booking
                  </Link>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/bookings/${encodeURIComponent(booking.id)}`}
                    className={buttonClasses({ variant: "primary", size: "sm" })}
                  >
                    View Booking Details
                  </Link>
                  <Link
                    href="/discover"
                    className={buttonClasses({ variant: "outline", size: "sm" })}
                  >
                    Start New Selection
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Server-Calculated Amount & Line Items */}
        <div className="lg:col-span-5 lg:sticky lg:top-20">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Amount Summary</CardTitle>
              <CardDescription>
                Server-calculated total in integer paise, displayed in ₹.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm tabular-nums">
              <div className="space-y-2 border-b border-border-subtle pb-3">
                {booking.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-2 text-xs"
                  >
                    <span className="flex min-w-0 items-start gap-1.5 text-ink-muted">
                      <Building2
                        className="h-3.5 w-3.5 text-brand shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span className="break-words">
                        {formatBookingItemTitle(item.titleSnapshot)}
                      </span>
                    </span>
                    <span className="font-medium text-ink shrink-0">
                      {formatInrFromPaise(item.lineTotalPaise)}
                    </span>
                  </div>
                ))}
              </div>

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
                <span>Payable (Simulated)</span>
                <span>{formatInrFromPaise(booking.totalPaise)}</span>
              </div>

              <div className="rounded-md border border-border-subtle bg-surface p-3 text-[11px] text-ink-muted flex items-start gap-2">
                <ShieldCheck
                  className="h-4 w-4 text-brand shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  Decoupled payment state machine: failed attempts leave your 15-minute
                  hold intact for retry until expiry.
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
