"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Plus,
  Save,
  Share2,
  Trash2,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { DestinationPhoto } from "@/components/destinations/DestinationPhoto";
import { WeatherSummaryCard } from "@/components/destinations/WeatherSummaryCard";
import { LazyRoutefolioMap, type MapPinItem } from "@/components/maps/LazyRoutefolioMap";
import {
  useRoadRouteOverlay,
  type RoadWaypointInput,
} from "@/components/maps/useRoadRouteOverlay";
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPlaceUrl,
  isValidIndiaCoord,
} from "@/lib/maps";
import { AiStatusBanner } from "@/components/planner/AiStatusBanner";
import { BudgetBreakdownCard } from "@/components/planner/BudgetBreakdownCard";
import { type CopilotChatEntry, CopilotPanel } from "@/components/planner/CopilotPanel";
import { DayTimelineList } from "@/components/planner/DayTimelineList";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ErrorState,
  Skeleton,
  buttonClasses,
} from "@/components/ui";
import { formatDurationCompact } from "@/lib/destinations-api";
import { formatNaturalDate, formatNaturalDateRange } from "@/lib/planner-dates";
import {
  type SavedTripDay,
  type SavedTripDetail,
  applyTripAiPatchBff,
  createTripShareBff,
  deleteOwnedTripBff,
  getOwnedTripByIdBff,
  revokeTripShareBff,
  suggestTripAiPatchBff,
  updateOwnedTripBff,
} from "@/lib/trips-api";
import { cn } from "@/lib/utils";

type MobileTab = "plan" | "budget" | "copilot";

export interface SavedTripDetailClientProps {
  tripId: string;
}

export function SavedTripDetailClient({ tripId }: SavedTripDetailClientProps) {
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [trip, setTrip] = React.useState<SavedTripDetail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = React.useState(0);

  // Local editable state
  const [titleInput, setTitleInput] = React.useState("");
  const [editingTitle, setEditingTitle] = React.useState(false);
  const [originInput, setOriginInput] = React.useState("");
  const [travelersInput, setTravelersInput] = React.useState(2);
  const [days, setDays] = React.useState<SavedTripDay[]>([]);
  const [selectedDayNum, setSelectedDayNum] = React.useState(1);
  const [selectedStopIndex, setSelectedStopIndex] = React.useState<number | null>(null);
  const [spotToAddSlug, setSpotToAddSlug] = React.useState("");
  const [hasUnsavedEdits, setHasUnsavedEdits] = React.useState(false);

  const [saving, setSaving] = React.useState(false);
  const [saveFeedback, setSaveFeedback] = React.useState<string | null>(null);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  // Share & delete controls
  const [shareModalOpen, setShareModalOpen] = React.useState(false);
  const [shareBusy, setShareBusy] = React.useState(false);
  const [copiedShare, setCopiedShare] = React.useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  // Persistent Copilot chat
  const [copilotBusy, setCopilotBusy] = React.useState(false);
  const [copilotError, setCopilotError] = React.useState<string | null>(null);
  const [copilotMessages, setCopilotMessages] = React.useState<CopilotChatEntry[]>([]);
  const [mobileTab, setMobileTab] = React.useState<MobileTab>("plan");

  const activeSavedDay =
    days.find((d) => d.dayNumber === selectedDayNum) ?? days[0] ?? null;

  const savedDayRoadWaypoints = React.useMemo<RoadWaypointInput[]>(() => {
    if (!activeSavedDay) return [];
    return activeSavedDay.stops
      .filter((stop) => isValidIndiaCoord(stop.lat, stop.lng))
      .map((stop) => ({
        lat: stop.lat as number,
        lng: stop.lng as number,
        label: stop.title,
      }));
  }, [activeSavedDay]);

  const savedDayRoadRoute = useRoadRouteOverlay({
    destinationSlug: trip?.destination.slug,
    waypoints: savedDayRoadWaypoints,
    enabled: Boolean(trip && savedDayRoadWaypoints.length >= 2),
  });

  React.useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function load() {
      try {
        const loaded = await getOwnedTripByIdBff(tripId, controller.signal);
        if (!active) return;
        setTrip(loaded);
        setTitleInput(loaded.title);
        setOriginInput(loaded.originCity);
        setTravelersInput(loaded.travelersCount);
        setDays(loaded.days);
        setSelectedDayNum(loaded.days[0]?.dayNumber ?? 1);
        setSpotToAddSlug(loaded.curatedSpots[0]?.slug ?? "");
        setHasUnsavedEdits(false);
        setError(null);
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        setError(err instanceof Error ? err.message : "Could not load saved trip.");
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
  }, [tripId, userId, reloadNonce]);

  function handleMoveStop(dayNumber: number, stopIndex: number, direction: -1 | 1) {
    setDays((prev) =>
      prev.map((day) => {
        if (day.dayNumber !== dayNumber) return day;
        const target = stopIndex + direction;
        if (target < 0 || target >= day.stops.length) return day;
        const nextStops = [...day.stops];
        const moved = nextStops[stopIndex]!;
        nextStops[stopIndex] = nextStops[target]!;
        nextStops[target] = moved;
        return {
          ...day,
          stops: nextStops.map((s, idx) => ({ ...s, sortOrder: idx + 1 })),
        };
      })
    );
    setSelectedStopIndex(null);
    setHasUnsavedEdits(true);
    setSaveFeedback(null);
  }

  function handleRemoveStop(dayNumber: number, stopIndex: number) {
    setDays((prev) =>
      prev.map((day) => {
        if (day.dayNumber !== dayNumber || day.stops.length <= 1) return day;
        const nextStops = day.stops
          .filter((_, idx) => idx !== stopIndex)
          .map((s, idx) => ({ ...s, sortOrder: idx + 1 }));
        return { ...day, stops: nextStops };
      })
    );
    setSelectedStopIndex(null);
    setHasUnsavedEdits(true);
    setSaveFeedback(null);
  }

  function isSavedSpotScheduled(daysList: SavedTripDay[], spotName: string): boolean {
    const clean = spotName.trim().toLowerCase();
    return daysList.some((day) =>
      day.stops.some((stop) => stop.title.trim().toLowerCase() === clean)
    );
  }

  function handleAddSpotToDay(dayNumber: number, targetSlug?: string) {
    if (!trip) return;
    const slugToUse = targetSlug ?? spotToAddSlug;
    const spot = trip.curatedSpots.find((s) => s.slug === slugToUse);
    if (!spot) return;
    if (isSavedSpotScheduled(days, spot.name)) return;

    const updated = days.map((day) => {
      if (day.dayNumber !== dayNumber) return day;
      const used = new Set(day.stops.map((s) => s.timeSlot));
      const timeSlot: "Morning" | "Afternoon" | "Evening" = !used.has("Afternoon")
        ? "Afternoon"
        : !used.has("Evening")
          ? "Evening"
          : "Morning";
      return {
        ...day,
        stops: [
          ...day.stops,
          {
            id: `local-${Date.now()}`,
            sortOrder: day.stops.length + 1,
            timeSlot,
            title: spot.name,
            notes: spot.description,
            lat: spot.lat,
            lng: spot.lng,
            isAiGenerated: false,
          },
        ],
      };
    });
    setDays(updated);
    setSelectedStopIndex(null);
    const nextUnscheduled = trip.curatedSpots.find(
      (s) => !isSavedSpotScheduled(updated, s.name)
    );
    if (nextUnscheduled) setSpotToAddSlug(nextUnscheduled.slug);
    setHasUnsavedEdits(true);
    setSaveFeedback(null);
  }

  async function handlePersistManualEdits() {
    if (!trip) return;
    setSaving(true);
    setSaveFeedback(null);
    setSaveError(null);
    try {
      const updated = await updateOwnedTripBff(trip.id, {
        title: titleInput.trim() || trip.title,
        originCity: originInput.trim().length >= 2 ? originInput.trim() : trip.originCity,
        travelersCount: travelersInput,
        days: days.map((day) => ({
          dayNumber: day.dayNumber,
          stops: day.stops.map((s, idx) => ({
            sortOrder: idx + 1,
            timeSlot: s.timeSlot,
            title: s.title,
            notes: s.notes,
            lat: s.lat,
            lng: s.lng,
            isAiGenerated: s.isAiGenerated,
          })),
        })),
      });
      setTrip(updated);
      setDays(updated.days);
      setTitleInput(updated.title);
      setEditingTitle(false);
      setHasUnsavedEdits(false);
      setSaveFeedback("All changes saved to My Trips.");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCopilotSend(instruction: string) {
    if (!trip) return;
    setCopilotMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", text: instruction },
    ]);
    setCopilotBusy(true);
    setCopilotError(null);

    try {
      const patch = await suggestTripAiPatchBff(trip.id, { instruction });
      if (patch.hasChanges === false) {
        setTrip((prev) => (prev ? { ...prev, pendingAiPatch: null } : prev));
        setCopilotMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            text: patch.changeNotes[0]
              ? `${patch.summary} ${patch.changeNotes[0]}`
              : patch.summary,
          },
        ]);
      } else {
        setTrip((prev) => (prev ? { ...prev, pendingAiPatch: patch } : prev));
        setCopilotMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            text: patch.summary,
            aiMeta: patch.aiMeta,
          },
        ]);
      }
    } catch (err) {
      setCopilotError(
        err instanceof Error ? err.message : "Could not prepare suggestion."
      );
    } finally {
      setCopilotBusy(false);
    }
  }

  async function handleReviewPatch(approve: boolean) {
    if (!trip) return;
    setSaving(true);
    setSaveError(null);
    try {
      const updated = await applyTripAiPatchBff(trip.id, approve);
      setTrip(updated);
      setDays(updated.days);
      setSelectedStopIndex(null);
      setHasUnsavedEdits(false);
      setSaveFeedback(
        approve
          ? "Suggested updates applied and saved."
          : "Dismissed suggested update; kept your current plan."
      );
      setCopilotMessages((prev) => [
        ...prev,
        {
          id: `s-${Date.now()}`,
          role: "assistant",
          text: approve
            ? "Approved updates applied and saved to your trip plan."
            : "Kept your existing trip plan unchanged.",
        },
      ]);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Could not review that suggestion."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleOpenShareModal() {
    if (!trip) return;
    setShareModalOpen(true);
    setCopiedShare(false);
    if (!trip.activeShareToken) {
      setShareBusy(true);
      try {
        const res = await createTripShareBff(trip.id);
        setTrip((prev) => (prev ? { ...prev, activeShareToken: res.shareToken } : prev));
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : "Could not create share link.");
      } finally {
        setShareBusy(false);
      }
    }
  }

  async function handleRevokeShare() {
    if (!trip) return;
    setShareBusy(true);
    try {
      await revokeTripShareBff(trip.id);
      setTrip((prev) => (prev ? { ...prev, activeShareToken: null } : prev));
      setShareModalOpen(false);
      setSaveFeedback("Share link revoked.");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not revoke share link.");
    } finally {
      setShareBusy(false);
    }
  }

  async function handleDeleteTrip() {
    if (!trip) return;
    setDeleting(true);
    try {
      await deleteOwnedTripBff(trip.id);
      router.replace("/trips");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not delete trip.");
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6">
        <Skeleton className="h-36 w-full" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Skeleton className="h-96 lg:col-span-7" />
          <Skeleton className="h-96 lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (error || !trip) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Could not open this trip plan"
          message={error ?? "Saved trip could not be found."}
          onRetry={() => {
            setLoading(true);
            setReloadNonce((n) => n + 1);
          }}
          action={
            <Link
              href="/trips"
              className={buttonClasses({ variant: "outline", size: "md" })}
            >
              Back to My Trips
            </Link>
          }
        />
      </div>
    );
  }

  const currentDay = days.find((d) => d.dayNumber === selectedDayNum) ?? days[0] ?? null;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/trips"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to My Trips</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={hasUnsavedEdits ? "primary" : "outline"}
            size="sm"
            isLoading={saving}
            loadingText="Saving..."
            onClick={() => void handlePersistManualEdits()}
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{hasUnsavedEdits ? "Save Changes" : "Save Trip"}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleOpenShareModal()}
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{trip.activeShareToken ? "Share Active" : "Share Trip"}</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-danger"
            onClick={() => setDeleteModalOpen(true)}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Delete</span>
          </Button>
        </div>
      </div>

      <AiStatusBanner aiMeta={trip.pendingAiPatch?.aiMeta ?? null} status={null} />

      {saveFeedback ? (
        <div
          role="status"
          className="rounded-md border border-success/35 bg-success-bg px-4 py-2.5 text-xs font-medium text-success"
        >
          {saveFeedback}
        </div>
      ) : null}

      {saveError ? (
        <ErrorState variant="inline" title="Could not update trip" message={saveError} />
      ) : null}

      {/* Mobile Tab Switcher */}
      <div
        role="tablist"
        aria-label="Mobile saved trip tabs"
        className="grid grid-cols-3 gap-1 rounded-lg border border-border-subtle bg-muted-surface p-1 lg:hidden"
      >
        {(
          [
            { id: "plan", label: "Day-by-day" },
            { id: "budget", label: "Budget & Places" },
            { id: "copilot", label: "Refine Trip" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mobileTab === tab.id}
            onClick={() => setMobileTab(tab.id)}
            className={cn(
              "rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer",
              mobileTab === tab.id
                ? "bg-brand text-brand-fg"
                : "text-ink-muted hover:text-ink"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left Column (60%) */}
        <div className="space-y-5 lg:col-span-7">
          <Card
            className={cn(
              "overflow-hidden p-0",
              mobileTab !== "plan" && "hidden lg:block"
            )}
          >
            <div className="grid grid-cols-1 sm:grid-cols-5">
              <div className="relative aspect-[4/3] sm:aspect-auto sm:col-span-2 bg-muted-surface">
                <DestinationPhoto
                  src={trip.destination.imageUrl}
                  alt={`${trip.destination.name}, ${trip.destination.state}`}
                  name={trip.destination.name}
                  state={trip.destination.state}
                  sizes="(min-width: 1024px) 25vw, 100vw"
                  priority
                />
              </div>

              <div className="p-5 sm:col-span-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-terracotta">
                    {trip.destination.name} · {trip.destination.state}
                  </span>
                  <Badge variant={hasUnsavedEdits ? "warning" : "sage"}>
                    {hasUnsavedEdits ? "Unsaved edits" : "Saved"}
                  </Badge>
                </div>

                {editingTitle ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={titleInput}
                      maxLength={120}
                      onChange={(e) => {
                        setTitleInput(e.target.value);
                        setHasUnsavedEdits(true);
                      }}
                      aria-label="Edit trip title"
                      className="rf-focus h-9 flex-1 rounded-md border border-border-subtle bg-surface px-2.5 text-sm font-bold text-ink"
                    />
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={() => void handlePersistManualEdits()}
                    >
                      Save
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <h1 className="font-display text-2xl font-bold text-ink">
                      {titleInput}
                    </h1>
                    <button
                      type="button"
                      aria-label="Rename this trip"
                      onClick={() => setEditingTitle(true)}
                      className="rounded p-1 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-muted tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatNaturalDateRange(trip.startDate, trip.endDate)} ({trip.nights}{" "}
                    nights)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {travelersInput} travelers from {originInput}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-ink-muted">
                      Origin city
                    </span>
                    <input
                      type="text"
                      value={originInput}
                      onChange={(e) => {
                        setOriginInput(e.target.value);
                        setHasUnsavedEdits(true);
                      }}
                      className="rf-focus h-8 w-full rounded border border-border-subtle bg-surface px-2 text-xs text-ink"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-ink-muted">
                      Travelers
                    </span>
                    <select
                      value={travelersInput}
                      onChange={(e) => {
                        setTravelersInput(Number(e.target.value));
                        setHasUnsavedEdits(true);
                      }}
                      className="rf-focus h-8 w-full rounded border border-border-subtle bg-surface px-2 text-xs text-ink tabular-nums"
                    >
                      {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? "Adult" : "Travelers"}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            </div>
          </Card>

          <Card className={cn(mobileTab !== "plan" && "hidden lg:block")}>
            <CardHeader className="space-y-3 border-b border-border-subtle pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-lg">Your day-by-day plan</CardTitle>
                  <CardDescription>
                    Reorder stops, add places worth exploring, and save anytime.
                  </CardDescription>
                </div>
                <Badge variant="sage" className="tabular-nums">
                  {days.length} Days
                </Badge>
              </div>

              <div
                role="tablist"
                aria-label="Trip days"
                className="flex flex-wrap gap-1.5"
              >
                {days.map((day) => (
                  <button
                    key={day.id}
                    type="button"
                    role="tab"
                    aria-selected={currentDay?.dayNumber === day.dayNumber}
                    onClick={() => {
                      setSelectedDayNum(day.dayNumber);
                      setSelectedStopIndex(null);
                    }}
                    className={cn(
                      "rf-focus rounded-md border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors cursor-pointer",
                      currentDay?.dayNumber === day.dayNumber
                        ? "border-brand bg-brand text-brand-fg"
                        : "border-border-subtle bg-muted-surface text-ink-muted hover:text-ink"
                    )}
                  >
                    Day {day.dayNumber}
                  </button>
                ))}
              </div>
            </CardHeader>

            {currentDay ? (
              <CardContent className="space-y-5 pt-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-ink">
                    Day {currentDay.dayNumber} · {trip.destination.name}
                  </h2>
                  <span className="text-xs font-medium text-ink-muted tabular-nums">
                    {formatNaturalDate(currentDay.tripDate)}
                  </span>
                </div>

                <DayTimelineList
                  dayNumber={currentDay.dayNumber}
                  stops={currentDay.stops}
                  selectedStopIndex={selectedStopIndex}
                  onSelectStop={(idx) => setSelectedStopIndex(idx)}
                  onMoveStop={handleMoveStop}
                  onRemoveStop={handleRemoveStop}
                />

                {(() => {
                  const dayPins: MapPinItem[] = [];
                  currentDay.stops.forEach((stop, idx) => {
                    const stopLat = stop.lat;
                    const stopLng = stop.lng;
                    if (
                      !isValidIndiaCoord(stopLat, stopLng) ||
                      typeof stopLng !== "number"
                    ) {
                      return;
                    }
                    dayPins.push({
                      id: `saved-day-${currentDay.dayNumber}-stop-${idx}`,
                      lat: stopLat,
                      lng: stopLng,
                      label: stop.title,
                      sublabel: `${stop.timeSlot} · Stop ${idx + 1}`,
                      kind: "sequence",
                      sequenceNumber: idx + 1,
                      googleMapsUrl: buildGoogleMapsPlaceUrl({
                        lat: stopLat,
                        lng: stopLng,
                        query: stop.title,
                      }),
                    });
                  });
                  if (dayPins.length === 0) return null;
                  const directionsUrl = buildGoogleMapsDirectionsUrl(dayPins);
                  return (
                    <div className="pt-2">
                      <LazyRoutefolioMap
                        title={`Day ${currentDay.dayNumber} in ${trip.destination.name}`}
                        pins={dayPins}
                        selectedPinId={
                          selectedStopIndex !== null
                            ? `saved-day-${currentDay.dayNumber}-stop-${selectedStopIndex}`
                            : null
                        }
                        onSelectPin={(pinId) => {
                          const parsed = Number(pinId.split("-stop-")[1]);
                          if (Number.isInteger(parsed)) {
                            setSelectedStopIndex(parsed);
                          }
                        }}
                        showSequencePolyline
                        roadRoute={savedDayRoadRoute}
                        sequenceDisclaimer="Illustrative visit sequence only — pin order matches Day stops, not actual road routes, distances, or live traffic."
                        heightClassName="h-64 sm:h-72"
                        headerAction={
                          directionsUrl ? (
                            <a
                              href={directionsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={buttonClasses({
                                variant: "outline",
                                size: "sm",
                              })}
                            >
                              <span>Directions in Google Maps</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          ) : null
                        }
                      />
                    </div>
                  );
                })()}

                {trip.curatedSpots.length > 0
                  ? (() => {
                      const unscheduled = trip.curatedSpots.filter(
                        (s) => !isSavedSpotScheduled(days, s.name)
                      );
                      const effectiveSlug = unscheduled.some(
                        (s) => s.slug === spotToAddSlug
                      )
                        ? spotToAddSlug
                        : (unscheduled[0]?.slug ?? spotToAddSlug);
                      return (
                        <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-4">
                          <select
                            aria-label="Add recommended stop to current day"
                            value={effectiveSlug}
                            onChange={(e) => setSpotToAddSlug(e.target.value)}
                            disabled={unscheduled.length === 0}
                            className="h-9 flex-1 min-w-44 rounded-md border border-border-subtle bg-surface px-2.5 text-xs text-ink disabled:opacity-60"
                          >
                            {trip.curatedSpots.map((spot) => {
                              const scheduled = isSavedSpotScheduled(days, spot.name);
                              return (
                                <option
                                  key={spot.slug}
                                  value={spot.slug}
                                  disabled={scheduled}
                                >
                                  {spot.name} ({spot.category} ·{" "}
                                  {formatDurationCompact(spot.defaultDurationMins)}
                                  {scheduled ? " · Already in trip" : ""})
                                </option>
                              );
                            })}
                          </select>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={unscheduled.length === 0}
                            onClick={() =>
                              handleAddSpotToDay(currentDay.dayNumber, effectiveSlug)
                            }
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {unscheduled.length === 0
                                ? "All stops included"
                                : `Add stop to Day ${currentDay.dayNumber}`}
                            </span>
                          </Button>
                        </div>
                      );
                    })()
                  : null}
              </CardContent>
            ) : null}
          </Card>

          <div className={cn(mobileTab !== "budget" && "hidden lg:block")}>
            <BudgetBreakdownCard
              estimate={trip.budgetBreakdown}
              discoverHref={`/discover?destination=${encodeURIComponent(
                trip.destination.slug
              )}&origin=${encodeURIComponent(originInput)}&start=${encodeURIComponent(
                trip.startDate.slice(0, 10)
              )}&end=${encodeURIComponent(
                trip.endDate.slice(0, 10)
              )}&travelers=${travelersInput}&tripId=${encodeURIComponent(trip.id)}${
                trip.selectedHotelId
                  ? `&hotelId=${encodeURIComponent(trip.selectedHotelId)}`
                  : ""
              }${
                trip.selectedTransportId
                  ? `&transportId=${encodeURIComponent(trip.selectedTransportId)}`
                  : ""
              }`}
              checkoutHref={
                trip.selectedHotelId || trip.selectedTransportId
                  ? `/bookings/checkout?tripId=${encodeURIComponent(trip.id)}`
                  : null
              }
            />
          </div>

          <div className={cn(mobileTab !== "budget" && "hidden lg:block")}>
            <WeatherSummaryCard
              slug={trip.destination.slug}
              destinationName={trip.destination.name}
              startDate={trip.startDate.slice(0, 10)}
              endDate={trip.endDate.slice(0, 10)}
              compact
            />
          </div>
        </div>

        {/* Right Column (40%) */}
        <div className="space-y-5 lg:col-span-5 lg:sticky lg:top-20">
          <div className={cn(mobileTab !== "copilot" && "hidden lg:block")}>
            <CopilotPanel
              destinationName={trip.destination.name}
              days={days}
              hasGeneratedPlan={days.length > 0}
              busy={copilotBusy}
              error={copilotError}
              messages={copilotMessages}
              pendingProposal={trip.pendingAiPatch}
              onSendInstruction={handleCopilotSend}
              onApplyProposal={() => void handleReviewPatch(true)}
              onDismissProposal={() => void handleReviewPatch(false)}
              onClearError={() => setCopilotError(null)}
            />
          </div>

          {trip.curatedSpots.length > 0 ? (
            <Card className={cn(mobileTab !== "budget" && "hidden lg:block")}>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  Places worth exploring ({trip.curatedSpots.length})
                </CardTitle>
                <CardDescription>
                  Handpicked attractions around {trip.destination.name}.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {trip.curatedSpots.slice(0, 5).map((spot) => (
                  <div
                    key={spot.id}
                    className="rounded-md border border-border-subtle bg-muted-surface px-3 py-2 text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{spot.name}</span>
                      <span className="text-[11px] text-ink-muted tabular-nums shrink-0">
                        {spot.defaultDurationMins} mins
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted line-clamp-2">
                      {spot.description}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      {/* Share Modal */}
      <Dialog open={shareModalOpen} onOpenChange={setShareModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Share privacy-safe trip link</DialogTitle>
            <DialogDescription>
              Anyone with this link sees your day-by-day plan only. Personal contact info,
              departure city, and bookings remain hidden.
            </DialogDescription>
          </DialogHeader>
          {shareBusy ? (
            <Skeleton className="h-12 w-full" />
          ) : trip.activeShareToken ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 rounded-md border border-border-subtle bg-muted-surface p-2.5 text-xs">
                <code className="flex-1 truncate text-ink-muted">
                  /trips/share/{trip.activeShareToken}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const url =
                      typeof window !== "undefined"
                        ? `${window.location.origin}/trips/share/${trip.activeShareToken}`
                        : `/trips/share/${trip.activeShareToken}`;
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
                  href={`/trips/share/${trip.activeShareToken}`}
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

      {/* Delete Modal */}
      <Dialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete trip plan?</DialogTitle>
            <DialogDescription>
              This permanently removes &ldquo;{trip.title}&rdquo; and disables any shared
              links for it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" size="sm" disabled={deleting}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="danger"
              size="sm"
              isLoading={deleting}
              loadingText="Deleting..."
              onClick={() => void handleDeleteTrip()}
            >
              Delete Permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
