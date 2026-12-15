"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Info,
  ShieldCheck,
  TrainFront,
  Users,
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
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
} from "@/components/ui";
import { formatInrFromPaise } from "@/lib/auth/types";
import {
  createBookingAttemptKey,
  createHeldBookingBff,
  estimateSimulatedTaxPaise,
  getBookingByIdBff,
  type BookingDto,
} from "@/lib/bookings-api";
import {
  computeDiscoveryQuoteBff,
  formatTransportDuration,
  formatTransportModeLabel,
  type DiscoveryQuoteResponse,
} from "@/lib/discovery-api";
import { getOwnedTripByIdBff, type SavedTripDetail } from "@/lib/trips-api";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parsePositiveInt(
  raw: string | null,
  fallback: number,
  min: number,
  max: number
): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) return fallback;
  return n;
}

function addDaysIso(startIso: string, deltaDays: number): string {
  const parsed = new Date(`${startIso}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return startIso;
  parsed.setUTCDate(parsed.getUTCDate() + deltaDays);
  return parsed.toISOString().slice(0, 10);
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function BookingCheckoutClient() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, isLoading: authLoading, error: authError, refreshAuth } = useAuth();

  const tripIdParam = searchParams.get("tripId")?.trim() || null;
  const hotelIdParam = searchParams.get("hotelId")?.trim() || null;
  const transportIdParam = searchParams.get("transportId")?.trim() || null;
  const checkInParam = searchParams.get("checkIn")?.trim() || null;
  const nightsParam = searchParams.get("nights");
  const travelersParam = searchParams.get("travelers");
  const roomsParam = searchParams.get("rooms");
  const roundTripParam = searchParams.get("roundTrip");

  const [linkedTrip, setLinkedTrip] = useState<SavedTripDetail | null>(null);
  const [quote, setQuote] = useState<DiscoveryQuoteResponse | null>(null);
  const [loadingContext, setLoadingContext] = useState(true);
  const [contextError, setContextError] = useState<string | null>(null);

  const [nights, setNights] = useState<number>(() =>
    parsePositiveInt(nightsParam, 3, 1, 14)
  );
  const [travelers, setTravelers] = useState<number>(() =>
    parsePositiveInt(travelersParam, 2, 1, 8)
  );
  const [rooms, setRooms] = useState<number>(() =>
    parsePositiveInt(
      roomsParam,
      Math.max(1, Math.ceil(parsePositiveInt(travelersParam, 2, 1, 8) / 2)),
      1,
      4
    )
  );
  const [roundTrip, setRoundTrip] = useState<boolean>(() => roundTripParam !== "false");
  const [checkInDate, setCheckInDate] = useState<string>(() =>
    checkInParam && ISO_DATE_RE.test(checkInParam) ? checkInParam : ""
  );

  const [leadTravelerNameDraft, setLeadTravelerNameDraft] = useState<string | null>(null);
  const [contactEmailDraft, setContactEmailDraft] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [heldBooking, setHeldBooking] = useState<BookingDto | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [replayedNotice, setReplayedNotice] = useState(false);
  const expirySyncAttemptedRef = useRef<string | null>(null);

  const attemptKeyRef = useRef<string>(createBookingAttemptKey());

  const leadTravelerName = leadTravelerNameDraft ?? user?.displayName ?? "";
  const contactEmailNote = contactEmailDraft ?? user?.email ?? "";

  const fullReturnUrl = useMemo(() => {
    const qs = searchParams.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }, [pathname, searchParams]);

  // Redirect unauthenticated users gracefully while preserving checkout query params
  useEffect(() => {
    if (!authLoading && !user && !authError) {
      router.replace(`/login?returnTo=${encodeURIComponent(fullReturnUrl)}`);
    }
  }, [authLoading, user, authError, router, fullReturnUrl]);

  // Hydrate linked saved trip + authoritative discovery quote cleanly in one async effect
  useEffect(() => {
    if (!user) return;

    const controller = new AbortController();
    let active = true;

    async function loadCheckoutContext() {
      setLoadingContext(true);
      setContextError(null);

      try {
        let resolvedTrip: SavedTripDetail | null = null;
        let effectiveNights = nights;
        let effectiveTravelers = travelers;
        let effectiveHotel = hotelIdParam;
        let effectiveTransport = transportIdParam;

        if (tripIdParam) {
          resolvedTrip = await getOwnedTripByIdBff(tripIdParam, controller.signal);
          if (!active) return;
          setLinkedTrip(resolvedTrip);
          if (!nightsParam) {
            effectiveNights = resolvedTrip.nights;
            setNights(resolvedTrip.nights);
          }
          if (!travelersParam) {
            effectiveTravelers = resolvedTrip.travelersCount;
            setTravelers(resolvedTrip.travelersCount);
            if (!roomsParam) {
              setRooms(Math.max(1, Math.ceil(resolvedTrip.travelersCount / 2)));
            }
          }
          if (!checkInParam && resolvedTrip.startDate) {
            setCheckInDate(resolvedTrip.startDate.slice(0, 10));
          }
          effectiveHotel = effectiveHotel || resolvedTrip.selectedHotelId;
          effectiveTransport = effectiveTransport || resolvedTrip.selectedTransportId;
        } else {
          setLinkedTrip(null);
        }

        if (!effectiveHotel && !effectiveTransport) {
          setQuote(null);
          return;
        }

        const result = await computeDiscoveryQuoteBff(
          {
            hotelId: effectiveHotel ?? undefined,
            transportId: effectiveTransport ?? undefined,
            nights: effectiveNights,
            travelers: effectiveTravelers,
            roundTrip,
          },
          controller.signal
        );
        if (!active) return;
        setQuote(result);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setContextError(
          err instanceof Error
            ? err.message
            : "Could not load simulated checkout summary."
        );
      } finally {
        if (active) setLoadingContext(false);
      }
    }

    void loadCheckoutContext();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    user,
    tripIdParam,
    hotelIdParam,
    transportIdParam,
    nightsParam,
    travelersParam,
    roomsParam,
    checkInParam,
    nights,
    travelers,
    roundTrip,
  ]);

  const effectiveHotelId = hotelIdParam || linkedTrip?.selectedHotelId || null;
  const effectiveTransportId =
    transportIdParam || linkedTrip?.selectedTransportId || null;

  // Reset attempt Idempotency-Key whenever editable configuration changes prior to holding
  useEffect(() => {
    if (!heldBooking) {
      attemptKeyRef.current = createBookingAttemptKey();
    }
  }, [
    effectiveHotelId,
    effectiveTransportId,
    nights,
    travelers,
    rooms,
    roundTrip,
    checkInDate,
    heldBooking,
  ]);

  const remainingSeconds =
    heldBooking?.status === "HELD" && heldBooking.holdExpiresAt
      ? Math.max(
          0,
          Math.floor((new Date(heldBooking.holdExpiresAt).getTime() - nowMs) / 1000)
        )
      : null;

  // Tick once per second while hold is active; sync EXPIRED state when countdown ends
  useEffect(() => {
    if (!heldBooking || heldBooking.status !== "HELD" || !heldBooking.holdExpiresAt) {
      return;
    }

    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [heldBooking]);

  useEffect(() => {
    if (
      heldBooking?.status === "HELD" &&
      remainingSeconds !== null &&
      remainingSeconds <= 0 &&
      expirySyncAttemptedRef.current !== heldBooking.id
    ) {
      expirySyncAttemptedRef.current = heldBooking.id;
      void getBookingByIdBff(heldBooking.id)
        .then((fresh) => setHeldBooking(fresh))
        .catch(() => {
          setHeldBooking((prev) => (prev ? { ...prev, status: "EXPIRED" } : prev));
        });
    }
  }, [heldBooking, remainingSeconds]);

  const handleReserveHold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveHotelId && !effectiveTransportId) return;

    const cleanName = leadTravelerName.trim();
    if (cleanName.length < 2) {
      setSubmitError("Enter the lead traveler's full name (at least 2 characters).");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const validStart =
        checkInDate && ISO_DATE_RE.test(checkInDate) ? checkInDate : undefined;
      const result = await createHeldBookingBff(
        {
          hotelId: effectiveHotelId ?? undefined,
          transportId: effectiveTransportId ?? undefined,
          tripId: linkedTrip?.id ?? undefined,
          leadTravelerName: cleanName,
          startDate: validStart,
          endDate: validStart ? addDaysIso(validStart, nights) : undefined,
          nights,
          travelersCount: travelers,
          rooms,
          roundTrip,
        },
        attemptKeyRef.current
      );

      setHeldBooking(result.booking);
      setReplayedNotice(result.replayed);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Could not place simulated booking hold."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestartHold = () => {
    attemptKeyRef.current = createBookingAttemptKey();
    expirySyncAttemptedRef.current = null;
    setHeldBooking(null);
    setReplayedNotice(false);
    setSubmitError(null);
  };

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
              href={`/login?returnTo=${encodeURIComponent(fullReturnUrl)}`}
              className={buttonClasses({ variant: "primary", size: "sm" })}
            >
              Sign In to Continue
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
          Redirecting to sign in before creating your simulated hold...
        </p>
        <Link
          href={`/login?returnTo=${encodeURIComponent(fullReturnUrl)}`}
          className={buttonClasses({ variant: "primary", size: "sm" })}
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (loadingContext) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <LoadingState title="Preparing your simulated checkout summary..." />
      </div>
    );
  }

  if (contextError) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <ErrorState
          title="Unable to load checkout details"
          message={contextError}
          action={
            <div className="flex flex-wrap gap-2">
              <Link
                href="/discover"
                className={buttonClasses({ variant: "primary", size: "sm" })}
              >
                Browse Stays &amp; Transport
              </Link>
              <Link
                href="/trips"
                className={buttonClasses({ variant: "outline", size: "sm" })}
              >
                Go to My Trips
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  if (!effectiveHotelId && !effectiveTransportId) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <EmptyState
          title="No stay or transport selected yet"
          description={
            linkedTrip
              ? `Your saved trip "${linkedTrip.title}" does not have a selected stay or transport route attached yet.`
              : "Pick a simulated stay, transport corridor, or both from Discovery before starting checkout."
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link
                href={
                  linkedTrip
                    ? `/discover?destination=${encodeURIComponent(
                        linkedTrip.destination.slug
                      )}&tripId=${encodeURIComponent(linkedTrip.id)}`
                    : "/discover"
                }
                className={buttonClasses({ variant: "primary", size: "sm" })}
              >
                Choose Stay &amp; Transport
              </Link>
              <Link
                href="/trips"
                className={buttonClasses({ variant: "outline", size: "sm" })}
              >
                View My Trips
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const staySubtotal = heldBooking
    ? heldBooking.staySubtotalPaise
    : quote?.hotel
      ? quote.hotel.pricePerNightPaise * nights * rooms
      : 0;
  const transportSubtotal = heldBooking
    ? heldBooking.transportSubtotalPaise
    : (quote?.transportSubtotalPaise ?? 0);
  const simulatedTax = heldBooking
    ? heldBooking.simulatedTaxPaise
    : estimateSimulatedTaxPaise(staySubtotal, transportSubtotal);
  const totalPaise = heldBooking
    ? heldBooking.totalPaise
    : staySubtotal + transportSubtotal + simulatedTax;

  const isExpired =
    heldBooking?.status === "EXPIRED" ||
    (heldBooking?.status === "HELD" &&
      remainingSeconds !== null &&
      remainingSeconds <= 0);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      {/* Header + Sandbox Disclosure */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="warning" icon={<Info className="h-3.5 w-3.5" />}>
            Preview Reservation — No Real Charges
          </Badge>
          {linkedTrip ? (
            <Badge variant="sage">Linked Trip · {linkedTrip.title}</Badge>
          ) : null}
        </div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {heldBooking
            ? "Simulated Booking Hold Summary"
            : "Review & Hold Your Selection"}
        </h1>
        <p className="max-w-2xl text-sm text-ink-muted">
          Everything here uses preview inventory and sample test pricing. No real airline
          tickets, hotel rooms, or bank charges are processed.
        </p>
      </div>

      {/* Hold Confirmation / Countdown Banner */}
      {heldBooking ? (
        <Card
          className={
            isExpired ? "border-warning/40 bg-warning-bg" : "border-brand/40 bg-sage/50"
          }
        >
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                {isExpired ? (
                  <AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-brand" aria-hidden="true" />
                )}
                <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Reference Code
                </span>
                <span className="rounded bg-surface px-2 py-0.5 font-mono text-sm font-bold text-ink border border-border-subtle">
                  {heldBooking.bookingRef}
                </span>
                <Badge variant={isExpired ? "warning" : "success"}>
                  {isExpired ? "EXPIRED" : heldBooking.status}
                </Badge>
                {replayedNotice ? (
                  <Badge variant="neutral">Idempotent Replay</Badge>
                ) : null}
              </div>

              <p className="text-sm text-ink">
                {isExpired
                  ? "This 15-minute simulated hold has expired. Start a fresh hold to continue."
                  : `Hold reserved for ${heldBooking.leadTravelerName}. Complete simulated payment before the timer ends.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {!isExpired && remainingSeconds !== null ? (
                <div className="flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-3.5 py-2 tabular-nums">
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

              {isExpired ? (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleRestartHold}
                >
                  Start New Hold
                </Button>
              ) : (
                <Link
                  href={`/bookings/${encodeURIComponent(heldBooking.id)}/pay`}
                  className={buttonClasses({ variant: "primary", size: "md" })}
                >
                  <span>Proceed to Simulated Payment</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Traveler Form + Configuration + Selections */}
        <div className="space-y-5 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Selected Stay &amp; Transit</CardTitle>
              <CardDescription>
                Prices shown in ₹ are recalculated strictly on the server.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {quote?.hotel ? (
                <div className="rounded-lg border border-border-subtle bg-muted-surface p-4 space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Building2
                        className="h-4 w-4 text-brand shrink-0"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {quote.hotel.name}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {quote.hotel.destination.name} · {quote.hotel.locality} ·{" "}
                          {quote.hotel.tier} tier
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-ink tabular-nums shrink-0">
                      {formatInrFromPaise(quote.hotel.pricePerNightPaise)} / night
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted tabular-nums">
                    {nights} {nights === 1 ? "night" : "nights"} × {rooms}{" "}
                    {rooms === 1 ? "room" : "rooms"} ={" "}
                    <span className="font-semibold text-ink">
                      {formatInrFromPaise(staySubtotal)}
                    </span>
                  </p>
                </div>
              ) : null}

              {quote?.transport ? (
                <div className="rounded-lg border border-border-subtle bg-muted-surface p-4 space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <TrainFront
                        className="h-4 w-4 text-brand shrink-0"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-semibold text-ink">
                          {quote.transport.carrierName} · {quote.transport.code}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {formatTransportModeLabel(quote.transport.mode)} ·{" "}
                          {quote.transport.originCity}
                          {quote.transport.originCode
                            ? ` (${quote.transport.originCode})`
                            : ""}{" "}
                          →{" "}
                          {quote.transport.arrivalCity ??
                            quote.transport.destination.name}
                          {quote.transport.arrivalCode
                            ? ` (${quote.transport.arrivalCode})`
                            : ""}{" "}
                          · {formatTransportDuration(quote.transport.durationMins)}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-ink tabular-nums shrink-0">
                      {formatInrFromPaise(quote.transport.pricePerPersonPaise)} / person
                    </span>
                  </div>
                  {quote.transport.onwardTransferNote ? (
                    <p className="text-[11px] text-ink-muted">
                      {quote.transport.onwardTransferNote}
                    </p>
                  ) : null}
                  <p className="text-xs text-ink-muted tabular-nums">
                    {travelers} {travelers === 1 ? "traveler" : "travelers"} (
                    {roundTrip ? "Round-trip" : "One-way"}) ={" "}
                    <span className="font-semibold text-ink">
                      {formatInrFromPaise(transportSubtotal)}
                    </span>
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Traveler &amp; Stay Details</CardTitle>
              <CardDescription>
                {heldBooking
                  ? "Hold locked with the traveler and room configuration below."
                  : "Confirm lead traveler details before placing your 15-minute simulated hold."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleReserveHold} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-1.5 sm:col-span-2">
                    <span className="text-xs font-medium text-ink">
                      Lead Traveler Full Name *
                    </span>
                    <Input
                      required
                      minLength={2}
                      maxLength={80}
                      disabled={Boolean(heldBooking)}
                      value={leadTravelerName}
                      onChange={(e) => setLeadTravelerNameDraft(e.target.value)}
                      placeholder="e.g., Aarav Mehta"
                    />
                  </label>

                  <label className="space-y-1.5 sm:col-span-2">
                    <span className="text-xs font-medium text-ink">
                      Contact Email (Preview Only)
                    </span>
                    <Input
                      type="email"
                      disabled={Boolean(heldBooking)}
                      value={contactEmailNote}
                      onChange={(e) => setContactEmailDraft(e.target.value)}
                      placeholder="Optional — no real emails are sent"
                    />
                  </label>

                  <label className="space-y-1.5">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-ink">
                      <CalendarDays
                        className="h-3.5 w-3.5 text-ink-muted"
                        aria-hidden="true"
                      />
                      <span>Check-in Date</span>
                    </span>
                    <Input
                      type="date"
                      disabled={Boolean(heldBooking)}
                      value={checkInDate}
                      onChange={(e) => setCheckInDate(e.target.value)}
                    />
                  </label>

                  <label className="space-y-1.5">
                    <span className="text-xs font-medium text-ink">Nights (1–14)</span>
                    <Input
                      type="number"
                      min={1}
                      max={14}
                      disabled={Boolean(heldBooking)}
                      value={nights}
                      onChange={(e) =>
                        setNights(Math.min(14, Math.max(1, Number(e.target.value) || 1)))
                      }
                    />
                  </label>

                  <label className="space-y-1.5">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-ink">
                      <Users className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                      <span>Travelers (1–8)</span>
                    </span>
                    <Input
                      type="number"
                      min={1}
                      max={8}
                      disabled={Boolean(heldBooking)}
                      value={travelers}
                      onChange={(e) => {
                        const nextTravelers = Math.min(
                          8,
                          Math.max(1, Number(e.target.value) || 1)
                        );
                        setTravelers(nextTravelers);
                        setRooms(Math.max(1, Math.ceil(nextTravelers / 2)));
                      }}
                    />
                  </label>

                  {effectiveHotelId ? (
                    <label className="space-y-1.5">
                      <span className="text-xs font-medium text-ink">Rooms (1–4)</span>
                      <Input
                        type="number"
                        min={1}
                        max={4}
                        disabled={Boolean(heldBooking)}
                        value={rooms}
                        onChange={(e) =>
                          setRooms(Math.min(4, Math.max(1, Number(e.target.value) || 1)))
                        }
                      />
                    </label>
                  ) : null}
                </div>

                {effectiveTransportId ? (
                  <label className="flex items-center gap-2 text-xs font-medium text-ink">
                    <input
                      type="checkbox"
                      disabled={Boolean(heldBooking)}
                      checked={roundTrip}
                      onChange={(e) => setRoundTrip(e.target.checked)}
                      className="h-4 w-4 rounded border-border-subtle text-brand"
                    />
                    <span>Include round-trip intercity transit</span>
                  </label>
                ) : null}

                {submitError ? (
                  <div className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-xs text-danger">
                    {submitError}
                  </div>
                ) : null}

                {!heldBooking ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <Link
                      href={
                        linkedTrip
                          ? `/trips/${encodeURIComponent(linkedTrip.id)}`
                          : "/discover"
                      }
                      className={buttonClasses({ variant: "outline", size: "sm" })}
                    >
                      Change Selection
                    </Link>
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      isLoading={submitting}
                      loadingText="Creating 15-min Hold..."
                    >
                      Reserve &amp; Hold (15 min)
                    </Button>
                  </div>
                ) : null}
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Itemized Integer-Paise Summary */}
        <div className="space-y-4 lg:col-span-5 lg:sticky lg:top-20">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Price Breakdown</CardTitle>
              <CardDescription>
                All figures are calculated in integer paise and shown in ₹.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm tabular-nums">
              {heldBooking ? (
                <div className="space-y-2 border-b border-border-subtle pb-3">
                  {heldBooking.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3 text-xs"
                    >
                      <span className="text-ink-muted">
                        {item.titleSnapshot} ({item.quantity} ×{" "}
                        {formatInrFromPaise(item.unitPricePaise)})
                      </span>
                      <span className="font-medium text-ink shrink-0">
                        {formatInrFromPaise(item.lineTotalPaise)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-muted">Stay subtotal</span>
                <span className="font-medium text-ink">
                  {formatInrFromPaise(staySubtotal)}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-muted">Transport subtotal</span>
                <span className="font-medium text-ink">
                  {formatInrFromPaise(transportSubtotal)}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-muted">
                  Simulated GST &amp; fees (12% stay, 5% transit)
                </span>
                <span className="font-medium text-ink">
                  {formatInrFromPaise(simulatedTax)}
                </span>
              </div>

              <div className="flex items-center justify-between border-t border-border-subtle pt-3 text-base font-bold text-ink">
                <span>Total (Simulated)</span>
                <span>{formatInrFromPaise(totalPaise)}</span>
              </div>

              <div className="rounded-md border border-border-subtle bg-surface p-3 text-[11px] text-ink-muted flex items-start gap-2">
                <ShieldCheck
                  className="h-4 w-4 text-brand shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  Backend recalculates every item from database catalog prices and holds
                  your booking for 15 minutes with idempotency protection.
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
