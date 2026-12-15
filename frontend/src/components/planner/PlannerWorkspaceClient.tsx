"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BookmarkCheck,
  Calendar,
  Check,
  Compass,
  Copy,
  ExternalLink,
  IndianRupee,
  Plus,
  Share2,
  Sparkles,
  Users,
  Wallet,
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
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Eyebrow,
  Field,
  Skeleton,
  buttonClasses,
} from "@/components/ui";
import { bffFetch } from "@/lib/api-client";
import { type GuestDraft, formatInrFromPaise, readApiError } from "@/lib/auth/types";
import {
  type BestMonthCode,
  type DestinationCategoryCode,
  type DestinationCuratedSpot,
  type IndiaRegionCode,
  fetchDestinations,
  formatDurationCompact,
} from "@/lib/destinations-api";
import {
  BUDGET_PRESETS,
  ORIGIN_HUB_CITIES,
  PLANNER_DESTINATION_OPTIONS,
  resolvePlannerDestinationSlug,
} from "@/lib/featured-destinations";
import {
  type BudgetMatchResponse,
  type CopilotPatchResponse,
  type GeneratePlanResponse,
  type PlannedDay,
  type PlannerAiMeta,
  type PlannerStatusDto,
  type PlannerTransportMode,
  type StayTierCode,
  type TripPaceCode,
  fetchDestinationSpotsDetailBff,
  fetchPlannerStatus,
  generateTripPlanBff,
  matchDestinationsByBudgetBff,
  requestCopilotSuggestionBff,
} from "@/lib/planner-api";
import {
  ISO_DATE_RE,
  addDaysIso,
  formatNaturalDate,
  formatNaturalDateRange,
  useTodayIso,
} from "@/lib/planner-dates";
import {
  createOwnedTripBff,
  createTripShareBff,
  revokeTripShareBff,
} from "@/lib/trips-api";
import { cn } from "@/lib/utils";
import { AiStatusBanner } from "./AiStatusBanner";
import { BudgetBreakdownCard } from "./BudgetBreakdownCard";
import { type CopilotChatEntry, CopilotPanel } from "./CopilotPanel";
import { DayTimelineList } from "./DayTimelineList";

type PlanningMode = "DESTINATION_FIRST" | "BUDGET_FIRST";
type MobileWorkspaceTab = "plan" | "budget" | "copilot";

const CATEGORY_FILTER_OPTIONS: ReadonlyArray<{
  value: "" | DestinationCategoryCode;
  label: string;
}> = [
  { value: "", label: "All Categories" },
  { value: "MOUNTAINS", label: "Mountains" },
  { value: "BEACHES", label: "Beaches" },
  { value: "HERITAGE", label: "Heritage" },
  { value: "NATURE", label: "Nature" },
  { value: "SPIRITUAL", label: "Spiritual" },
  { value: "METRO", label: "Metros" },
];

const REGION_FILTER_OPTIONS: ReadonlyArray<{
  value: "" | IndiaRegionCode;
  label: string;
}> = [
  { value: "", label: "All Regions" },
  { value: "NORTH", label: "North India" },
  { value: "SOUTH", label: "South India" },
  { value: "WEST", label: "West India" },
  { value: "EAST", label: "East India" },
  { value: "NORTHEAST", label: "Northeast India" },
  { value: "CENTRAL", label: "Central India" },
  { value: "ISLANDS", label: "Islands" },
];

const MONTH_OPTIONS: readonly BestMonthCode[] = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function parseInitialBudgetRupees(rawBudget: string | null): number {
  const numeric = Number(String(rawBudget ?? "").replace(/[^\d]/g, ""));
  if (Number.isFinite(numeric) && numeric >= 2000 && numeric <= 1000000) {
    return numeric;
  }
  return 20000;
}

export function PlannerWorkspaceClient() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const searchParams = useSearchParams();

  const urlMode: PlanningMode =
    searchParams.get("mode") === "budget" ? "BUDGET_FIRST" : "DESTINATION_FIRST";
  const initialDestSlug = searchParams.get("destination")
    ? resolvePlannerDestinationSlug(searchParams.get("destination"))
    : "munnar";
  const initialOrigin = searchParams.get("origin")?.trim() || "";
  const initialStartParam = searchParams.get("start") ?? "";
  const initialEndParam = searchParams.get("end") ?? "";
  const hasValidStartParam = ISO_DATE_RE.test(initialStartParam);
  const hasValidEndParam = ISO_DATE_RE.test(initialEndParam);
  const parsedTravelers = Number(searchParams.get("travelers"));
  const initialTravelers =
    Number.isInteger(parsedTravelers) && parsedTravelers >= 1 && parsedTravelers <= 8
      ? parsedTravelers
      : 2;

  const initialSelectedHotelId = (searchParams.get("hotelId") ?? "").trim() || null;
  const initialSelectedTransportId =
    (searchParams.get("transportId") ?? "").trim() || null;
  const hasAutoOrigin =
    initialOrigin.length >= 2 ||
    Boolean(initialSelectedHotelId) ||
    Boolean(initialSelectedTransportId);

  const todayIso = useTodayIso();
  const defaultStart = todayIso ? addDaysIso(todayIso, 14) : "";
  const defaultEnd = todayIso ? addDaysIso(todayIso, 17) : "";

  const [planningMode, setPlanningMode] = React.useState<PlanningMode>(urlMode);
  const [originCity, setOriginCity] = React.useState(initialOrigin || "Bengaluru");
  const [destinationSlug, setDestinationSlug] = React.useState(initialDestSlug);
  const [customStartDate, setCustomStartDate] = React.useState<string | null>(
    hasValidStartParam ? initialStartParam : null
  );
  const [customEndDate, setCustomEndDate] = React.useState<string | null>(
    hasValidEndParam ? initialEndParam : null
  );
  const startDate = customStartDate ?? defaultStart;
  const endDate = customEndDate ?? defaultEnd;

  const [travelersCount, setTravelersCount] = React.useState(initialTravelers);
  const [budgetRupees, setBudgetRupees] = React.useState(() =>
    parseInitialBudgetRupees(searchParams.get("budget"))
  );
  const [budgetNights, setBudgetNights] = React.useState(3);
  const [budgetMonth, setBudgetMonth] = React.useState<"" | BestMonthCode>("");
  const [budgetCategory, setBudgetCategory] = React.useState<
    "" | DestinationCategoryCode
  >("");
  const [budgetRegion, setBudgetRegion] = React.useState<"" | IndiaRegionCode>("");

  const initialStayTierRaw = (searchParams.get("stayTier") ?? "").trim().toUpperCase();
  const initialStayTier: "" | StayTierCode =
    initialStayTierRaw === "BUDGET" ||
    initialStayTierRaw === "BALANCED" ||
    initialStayTierRaw === "COMFORT"
      ? initialStayTierRaw
      : "";
  const initialTransportRaw = (searchParams.get("transport") ?? "").trim().toUpperCase();
  const initialTransport: "" | PlannerTransportMode =
    initialTransportRaw === "FLIGHT" ||
    initialTransportRaw === "TRAIN" ||
    initialTransportRaw === "BUS" ||
    initialTransportRaw === "ANY"
      ? initialTransportRaw
      : "";
  const initialSelectedHotelName = searchParams.get("hotelName")?.trim() || "";
  const initialSelectedTransportName = searchParams.get("transportName")?.trim() || "";

  const [stayTierOverride, setStayTierOverride] = React.useState<"" | StayTierCode>(
    initialStayTier
  );
  const [transportOverride, setTransportOverride] = React.useState<
    "" | PlannerTransportMode
  >(initialTransport);
  const [selectedHotelId, setSelectedHotelId] = React.useState<string | null>(
    initialSelectedHotelId
  );
  const [selectedTransportId, setSelectedTransportId] = React.useState<string | null>(
    initialSelectedTransportId
  );
  const [paceOverride, setPaceOverride] = React.useState<"" | TripPaceCode>("");

  const [catalogOptions, setCatalogOptions] = React.useState<
    Array<{ slug: string; label: string; estBudgetPaise: number }>
  >([...PLANNER_DESTINATION_OPTIONS]);

  const [plannerStatus, setPlannerStatus] = React.useState<PlannerStatusDto | null>(null);
  const [planningBusy, setPlanningBusy] = React.useState(hasAutoOrigin);
  const [planningError, setPlanningError] = React.useState<string | null>(null);

  const [budgetResult, setBudgetResult] = React.useState<BudgetMatchResponse | null>(
    null
  );
  const [generatedPlan, setGeneratedPlan] = React.useState<GeneratePlanResponse | null>(
    null
  );
  const [activeDays, setActiveDays] = React.useState<PlannedDay[]>([]);
  const [selectedDayNum, setSelectedDayNum] = React.useState(1);
  const [selectedStopIndex, setSelectedStopIndex] = React.useState<number | null>(null);
  const [curatedSpots, setCuratedSpots] = React.useState<DestinationCuratedSpot[]>([]);
  const [spotToAddSlug, setSpotToAddSlug] = React.useState("");
  const [mobileTab, setMobileTab] = React.useState<MobileWorkspaceTab>("plan");

  // Save & Share trip actions state
  const [savedTripId, setSavedTripId] = React.useState<string | null>(null);
  const [shareToken, setShareToken] = React.useState<string | null>(null);
  const [tripActionBusy, setTripActionBusy] = React.useState(false);
  const [tripActionFeedback, setTripActionFeedback] = React.useState<string | null>(null);
  const [tripActionError, setTripActionError] = React.useState<string | null>(null);
  const [copiedShareUrl, setCopiedShareUrl] = React.useState(false);

  // Interactive refinement state
  const [copilotBusy, setCopilotBusy] = React.useState(false);
  const [copilotError, setCopilotError] = React.useState<string | null>(null);
  const [copilotMessages, setCopilotMessages] = React.useState<CopilotChatEntry[]>([]);
  const [pendingProposal, setPendingProposal] =
    React.useState<CopilotPatchResponse | null>(null);

  // Guest draft continuity state
  const [drafts, setDrafts] = React.useState<GuestDraft[]>([]);
  const [draftBusy, setDraftBusy] = React.useState(false);
  const [draftFeedback, setDraftFeedback] = React.useState<string | null>(null);
  const [draftError, setDraftError] = React.useState<string | null>(null);

  const autoRanRef = React.useRef(false);

  const activeAiMeta: PlannerAiMeta | null =
    planningMode === "BUDGET_FIRST"
      ? (budgetResult?.aiMeta ?? null)
      : (pendingProposal?.aiMeta ?? generatedPlan?.aiMeta ?? null);

  const destinationOptions = catalogOptions.some((d) => d.slug === destinationSlug)
    ? catalogOptions
    : [
        { slug: destinationSlug, label: destinationSlug, estBudgetPaise: 1450000 },
        ...catalogOptions,
      ];

  React.useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadInitialMeta() {
      const [catalogRes, statusRes] = await Promise.allSettled([
        fetchDestinations(
          { page: 1, pageSize: 100, sort: "name_asc" },
          controller.signal
        ),
        fetchPlannerStatus(controller.signal),
      ]);
      if (!active) return;
      if (catalogRes.status === "fulfilled" && catalogRes.value.items.length > 0) {
        setCatalogOptions(
          catalogRes.value.items.map((item) => ({
            slug: item.slug,
            label: `${item.name}, ${item.state}`,
            estBudgetPaise: item.budgetMidPaise,
          }))
        );
      }
      if (statusRes.status === "fulfilled") {
        setPlannerStatus(statusRes.value);
      }
    }

    void loadInitialMeta();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  React.useEffect(() => {
    let active = true;
    async function loadDrafts() {
      try {
        const res = await bffFetch("/auth/guest/drafts", { method: "GET" });
        if (!res.ok || !active) return;
        const data = (await res.json()) as { drafts?: GuestDraft[] };
        if (active && Array.isArray(data.drafts)) {
          setDrafts(data.drafts);
        }
      } catch {
        // Ignore guest draft check errors
      }
    }
    void loadDrafts();
    return () => {
      active = false;
    };
  }, [userId]);

  const executeDestinationPlan = React.useCallback(
    async (opts?: {
      overrideSlug?: string;
      overrideStart?: string;
      overrideEnd?: string;
    }) => {
      const targetSlug = opts?.overrideSlug ?? destinationSlug;
      const targetStart = opts?.overrideStart ?? startDate;
      const targetEnd = opts?.overrideEnd ?? endDate;

      if (originCity.trim().length < 2) {
        setPlanningError("Enter your departure city in India (at least 2 characters).");
        setPlanningBusy(false);
        return;
      }
      if (!targetStart || !targetEnd || targetEnd <= targetStart) {
        setPlanningError("Choose a return date at least 1 night after departure.");
        setPlanningBusy(false);
        return;
      }

      setPlanningBusy(true);
      setPlanningError(null);
      setPendingProposal(null);
      setCopilotMessages([]);
      setCopilotError(null);
      setSavedTripId(null);
      setShareToken(null);
      setTripActionFeedback(null);
      setTripActionError(null);

      try {
        const [planRes, detailRes] = await Promise.all([
          generateTripPlanBff({
            destinationSlug: targetSlug,
            originCity: originCity.trim(),
            startDate: targetStart,
            endDate: targetEnd,
            travelersCount,
            stayTier: stayTierOverride || undefined,
            transportMode: transportOverride || undefined,
            pace: paceOverride || undefined,
            hotelId:
              opts?.overrideSlug && opts.overrideSlug !== initialDestSlug
                ? undefined
                : selectedHotelId || undefined,
            transportId:
              opts?.overrideSlug && opts.overrideSlug !== initialDestSlug
                ? undefined
                : selectedTransportId || undefined,
          }),
          fetchDestinationSpotsDetailBff(targetSlug),
        ]);

        const spots = Array.isArray(detailRes?.curatedSpots)
          ? detailRes.curatedSpots
          : [];
        setGeneratedPlan(planRes);
        setActiveDays(planRes.days);
        setSelectedDayNum(planRes.days[0]?.dayNumber ?? 1);
        setCuratedSpots(spots);
        setSpotToAddSlug(spots[0]?.slug ?? "");
        setMobileTab("plan");
      } catch (err) {
        setPlanningError(
          err instanceof Error ? err.message : "Could not build your trip plan."
        );
      } finally {
        setPlanningBusy(false);
      }
    },
    [
      destinationSlug,
      endDate,
      initialDestSlug,
      originCity,
      paceOverride,
      selectedHotelId,
      selectedTransportId,
      startDate,
      stayTierOverride,
      transportOverride,
      travelersCount,
    ]
  );

  const executeBudgetMatch = React.useCallback(async () => {
    if (originCity.trim().length < 2) {
      setPlanningError("Enter your departure city in India (at least 2 characters).");
      setPlanningBusy(false);
      return;
    }
    const sanitizedBudgetRupees = Math.max(2000, Math.round(budgetRupees));
    setPlanningBusy(true);
    setPlanningError(null);

    try {
      const res = await matchDestinationsByBudgetBff({
        originCity: originCity.trim(),
        budgetPaise: sanitizedBudgetRupees * 100,
        nights: budgetNights,
        travelersCount,
        month: budgetMonth || undefined,
        category: budgetCategory || undefined,
        region: budgetRegion || undefined,
        stayTier: stayTierOverride || undefined,
        transportMode: transportOverride || undefined,
        maxResults: 6,
      });
      setBudgetResult(res);
    } catch (err) {
      setPlanningError(
        err instanceof Error ? err.message : "Could not find trips for that budget."
      );
    } finally {
      setPlanningBusy(false);
    }
  }, [
    budgetCategory,
    budgetMonth,
    budgetNights,
    budgetRegion,
    budgetRupees,
    originCity,
    stayTierOverride,
    transportOverride,
    travelersCount,
  ]);

  React.useEffect(() => {
    if (autoRanRef.current || !hasAutoOrigin) return;
    if (urlMode === "DESTINATION_FIRST" && (!startDate || !endDate)) return;
    const timer = window.setTimeout(() => {
      if (autoRanRef.current) return;
      autoRanRef.current = true;
      if (urlMode === "BUDGET_FIRST") {
        void executeBudgetMatch();
      } else {
        void executeDestinationPlan();
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    endDate,
    executeBudgetMatch,
    executeDestinationPlan,
    hasAutoOrigin,
    startDate,
    urlMode,
  ]);

  async function handleSelectBudgetDestination(slug: string) {
    setPlanningMode("DESTINATION_FIRST");
    setDestinationSlug(slug);
    const baseStart = startDate || (todayIso ? addDaysIso(todayIso, 14) : "2026-12-15");
    const targetEnd = addDaysIso(baseStart, budgetNights);
    setCustomStartDate(baseStart);
    setCustomEndDate(targetEnd);
    await executeDestinationPlan({
      overrideSlug: slug,
      overrideStart: baseStart,
      overrideEnd: targetEnd,
    });
  }

  function handleMoveStop(dayNumber: number, stopIndex: number, direction: -1 | 1) {
    setActiveDays((prev) =>
      prev.map((day) => {
        if (day.dayNumber !== dayNumber) return day;
        const targetIndex = stopIndex + direction;
        if (targetIndex < 0 || targetIndex >= day.stops.length) return day;
        const nextStops = [...day.stops];
        const moved = nextStops[stopIndex]!;
        nextStops[stopIndex] = nextStops[targetIndex]!;
        nextStops[targetIndex] = moved;
        return {
          ...day,
          stops: nextStops.map((s, idx) => ({ ...s, sortOrder: idx + 1 })),
        };
      })
    );
    setSelectedStopIndex(null);
  }

  function handleRemoveStop(dayNumber: number, stopIndex: number) {
    setActiveDays((prev) =>
      prev.map((day) => {
        if (day.dayNumber !== dayNumber) return day;
        if (day.stops.length <= 1) return day;
        const remaining = day.stops
          .filter((_, idx) => idx !== stopIndex)
          .map((s, idx) => ({ ...s, sortOrder: idx + 1 }));
        return { ...day, stops: remaining };
      })
    );
    setSelectedStopIndex(null);
  }

  function isSpotScheduledAnywhere(
    daysList: PlannedDay[],
    spot: DestinationCuratedSpot
  ): boolean {
    const cleanName = spot.name.trim().toLowerCase();
    return daysList.some((day) =>
      day.stops.some(
        (stop) =>
          stop.curatedSpotSlug === spot.slug ||
          stop.title.trim().toLowerCase() === cleanName
      )
    );
  }

  function handleAddCuratedSpot(dayNumber: number, targetSlug?: string) {
    const slugToUse = targetSlug ?? spotToAddSlug;
    const spot = curatedSpots.find((s) => s.slug === slugToUse);
    if (!spot) return;
    if (isSpotScheduledAnywhere(activeDays, spot)) return;

    const updatedDays = activeDays.map((day) => {
      if (day.dayNumber !== dayNumber) return day;
      const usedSlots = new Set(day.stops.map((s) => s.timeSlot));
      const timeSlot: "Morning" | "Afternoon" | "Evening" = !usedSlots.has("Afternoon")
        ? "Afternoon"
        : !usedSlots.has("Evening")
          ? "Evening"
          : "Morning";
      return {
        ...day,
        stops: [
          ...day.stops,
          {
            sortOrder: day.stops.length + 1,
            timeSlot,
            curatedSpotSlug: spot.slug,
            title: spot.name,
            notes: spot.description,
            lat: spot.lat,
            lng: spot.lng,
            isAiGenerated: false,
          },
        ],
      };
    });

    setActiveDays(updatedDays);
    setSelectedStopIndex(null);
    const nextUnscheduled = curatedSpots.find(
      (s) => !isSpotScheduledAnywhere(updatedDays, s)
    );
    if (nextUnscheduled) {
      setSpotToAddSlug(nextUnscheduled.slug);
    }
  }

  async function handleCopilotSend(instruction: string) {
    if (!generatedPlan || activeDays.length === 0) return;

    const userEntry: CopilotChatEntry = {
      id: `usr-${Date.now()}`,
      role: "user",
      text: instruction,
    };
    setCopilotMessages((prev) => [...prev, userEntry]);
    setCopilotBusy(true);
    setCopilotError(null);

    try {
      const proposal = await requestCopilotSuggestionBff({
        destinationSlug: generatedPlan.destination.slug,
        originCity: generatedPlan.originCity,
        startDate: generatedPlan.startDate,
        nights: generatedPlan.nights,
        travelersCount: generatedPlan.travelersCount,
        instruction,
        stayTier: stayTierOverride || undefined,
        transportMode: transportOverride || undefined,
        pace: paceOverride || undefined,
        currentDays: activeDays.map((day) => ({
          dayNumber: day.dayNumber,
          theme: day.theme,
          stops: day.stops.map((stop) => ({
            timeSlot: stop.timeSlot,
            curatedSpotSlug: stop.curatedSpotSlug,
            title: stop.title,
            notes: stop.notes,
          })),
        })),
      });

      if (proposal.hasChanges === false) {
        setPendingProposal(null);
        setCopilotMessages((prev) => [
          ...prev,
          {
            id: `ast-${Date.now()}`,
            role: "assistant",
            text: proposal.changeNotes[0]
              ? `${proposal.summary} ${proposal.changeNotes[0]}`
              : proposal.summary,
          },
        ]);
      } else {
        setPendingProposal(proposal);
        setCopilotMessages((prev) => [
          ...prev,
          {
            id: `ast-${Date.now()}`,
            role: "assistant",
            text: proposal.summary,
            aiMeta: proposal.aiMeta,
          },
        ]);
      }
    } catch (err) {
      setCopilotError(
        err instanceof Error ? err.message : "Could not prepare refinement suggestions."
      );
    } finally {
      setCopilotBusy(false);
    }
  }

  function handleApplyProposal() {
    if (!pendingProposal) return;
    setActiveDays(pendingProposal.proposedDays);
    setPendingProposal(null);
    setSelectedStopIndex(null);
    setCopilotMessages((prev) => [
      ...prev,
      {
        id: `sys-${Date.now()}`,
        role: "assistant",
        text: "Applied those changes to your day-by-day plan.",
      },
    ]);
  }

  function handleDismissProposal() {
    if (!pendingProposal) return;
    setPendingProposal(null);
    setCopilotMessages((prev) => [
      ...prev,
      {
        id: `sys-${Date.now()}`,
        role: "assistant",
        text: "Kept your current day-by-day plan unchanged.",
      },
    ]);
  }

  async function ensureSavedTripForAccount(): Promise<string | null> {
    if (!generatedPlan) return null;
    if (savedTripId) return savedTripId;

    const saved = await createOwnedTripBff({
      destinationSlug: generatedPlan.destination.slug,
      originCity: generatedPlan.originCity,
      startDate: generatedPlan.startDate,
      endDate: generatedPlan.endDate,
      travelersCount: generatedPlan.travelersCount,
      planningMode: budgetResult ? "BUDGET_FIRST" : "DESTINATION_FIRST",
      stayTier: stayTierOverride || undefined,
      transportMode: transportOverride || undefined,
      selectedHotelId:
        generatedPlan.budgetBreakdown.sampleHotel.id ?? selectedHotelId ?? undefined,
      selectedTransportId:
        generatedPlan.budgetBreakdown.sampleTransport.id ??
        selectedTransportId ??
        undefined,
      recommendationReason: generatedPlan.recommendationReason,
      days: activeDays.map((day) => ({
        dayNumber: day.dayNumber,
        stops: day.stops.map((stop, idx) => ({
          sortOrder: idx + 1,
          timeSlot: stop.timeSlot,
          title: stop.title,
          notes: stop.notes,
          lat: stop.lat,
          lng: stop.lng,
          isAiGenerated: stop.isAiGenerated,
        })),
      })),
    });
    setSavedTripId(saved.id);
    return saved.id;
  }

  async function handleSaveTripAction() {
    setTripActionError(null);
    setTripActionFeedback(null);

    if (!user) {
      await handleSaveGuestDraft();
      return;
    }

    setTripActionBusy(true);
    try {
      const id = await ensureSavedTripForAccount();
      if (id) {
        setTripActionFeedback(
          "Trip plan saved to My Trips. Reopen anytime to edit stops, rename, or share."
        );
      }
    } catch (err) {
      setTripActionError(
        err instanceof Error ? err.message : "Could not save this trip plan."
      );
    } finally {
      setTripActionBusy(false);
    }
  }

  async function handleShareTripAction() {
    setTripActionError(null);
    setTripActionFeedback(null);

    if (!user) {
      setTripActionError(
        "Sign in with Google or a demo account first to create a revocable share link."
      );
      return;
    }

    setTripActionBusy(true);
    try {
      const id = await ensureSavedTripForAccount();
      if (!id) return;
      const res = await createTripShareBff(id);
      setShareToken(res.shareToken);
      setTripActionFeedback(
        "Privacy-safe share link ready. Only your trip schedule and destination highlights are visible."
      );
    } catch (err) {
      setTripActionError(
        err instanceof Error ? err.message : "Could not create a share link."
      );
    } finally {
      setTripActionBusy(false);
    }
  }

  async function handleRevokeShareAction() {
    if (!savedTripId) return;
    setTripActionBusy(true);
    setTripActionError(null);
    try {
      await revokeTripShareBff(savedTripId);
      setShareToken(null);
      setTripActionFeedback("Share link revoked. Previous shared URLs are now inactive.");
    } catch (err) {
      setTripActionError(
        err instanceof Error ? err.message : "Could not revoke the share link."
      );
    } finally {
      setTripActionBusy(false);
    }
  }

  async function handleSaveGuestDraft() {
    setDraftError(null);
    setDraftFeedback(null);
    if (originCity.trim().length < 2) {
      setDraftError("Enter a departure city in India before saving a trip draft.");
      return;
    }
    const targetStart = startDate || (todayIso ? addDaysIso(todayIso, 14) : "2026-12-15");
    const targetEnd = endDate || addDaysIso(targetStart, 3);
    if (targetEnd <= targetStart) {
      setDraftError("Choose valid return dates before saving a draft.");
      return;
    }

    setDraftBusy(true);
    try {
      const ensureRes = await bffFetch("/auth/guest", { method: "POST" });
      if (!ensureRes.ok) {
        const err = await readApiError(ensureRes, "Could not start guest session.");
        setDraftError(err.message);
        return;
      }

      const activeTotalPaise =
        generatedPlan?.budgetBreakdown.estStayTravelPaise ??
        (destinationOptions.find((d) => d.slug === destinationSlug)?.estBudgetPaise ||
          1450000);

      const res = await bffFetch("/auth/guest/drafts", {
        method: "POST",
        body: JSON.stringify({
          destinationSlug: generatedPlan?.destination.slug ?? destinationSlug,
          originCity: originCity.trim(),
          startDate: targetStart,
          endDate: targetEnd,
          travelersCount,
          planningMode,
          estStayTravelPaise: activeTotalPaise,
        }),
      });
      if (!res.ok) {
        const err = await readApiError(res, "Could not save temporary draft.");
        setDraftError(err.message);
        return;
      }

      const draftsRes = await bffFetch("/auth/guest/drafts", { method: "GET" });
      if (draftsRes.ok) {
        const data = (await draftsRes.json()) as { drafts?: GuestDraft[] };
        if (Array.isArray(data.drafts)) setDrafts(data.drafts);
      }
      setDraftFeedback(
        "Temporary draft saved in your browser session. Sign in anytime to move it permanently into My Trips."
      );
    } catch {
      setDraftError("Network error while saving temporary draft.");
    } finally {
      setDraftBusy(false);
    }
  }

  const currentDay =
    activeDays.find((d) => d.dayNumber === selectedDayNum) ?? activeDays[0] ?? null;

  const dayRoadWaypoints = React.useMemo<RoadWaypointInput[]>(() => {
    if (!currentDay) return [];
    return currentDay.stops
      .filter((stop) => isValidIndiaCoord(stop.lat, stop.lng))
      .map((stop) => ({
        lat: stop.lat as number,
        lng: stop.lng as number,
        label: stop.title,
      }));
  }, [currentDay]);

  const dayRoadRoute = useRoadRouteOverlay({
    destinationSlug: generatedPlan?.destination.slug,
    waypoints: dayRoadWaypoints,
    enabled:
      planningMode === "DESTINATION_FIRST" &&
      Boolean(generatedPlan) &&
      dayRoadWaypoints.length >= 2,
  });

  const shareUrlPath = shareToken ? `/trips/share/${shareToken}` : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      {/* Header & Mode Switch */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <Eyebrow>INDIAN TRIP STUDIO</Eyebrow>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-hero-heading">
              Plan your next adventure.
            </h1>
            <p className="max-w-2xl text-xs sm:text-sm leading-relaxed text-ink-muted">
              Start with a destination you have in mind or explore curated places across
              India that match your stay and travel budget.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Planner mode"
            className="inline-grid grid-cols-2 rounded-lg border border-border-subtle bg-muted-surface p-1 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={planningMode === "DESTINATION_FIRST"}
              onClick={() => {
                setPlanningMode("DESTINATION_FIRST");
                setPlanningError(null);
              }}
              className={cn(
                "rf-focus inline-flex items-center justify-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
                planningMode === "DESTINATION_FIRST"
                  ? "bg-brand text-brand-fg shadow-xs"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>By destination</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={planningMode === "BUDGET_FIRST"}
              onClick={() => {
                setPlanningMode("BUDGET_FIRST");
                setPlanningError(null);
              }}
              className={cn(
                "rf-focus inline-flex items-center justify-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
                planningMode === "BUDGET_FIRST"
                  ? "bg-brand text-brand-fg shadow-xs"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
              <span>By budget</span>
            </button>
          </div>
        </div>

        <AiStatusBanner aiMeta={activeAiMeta} status={plannerStatus} />
      </header>

      {/* Planner Controls Card */}
      <Card>
        <CardContent className="pt-5 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (planningMode === "BUDGET_FIRST") {
                void executeBudgetMatch();
              } else {
                void executeDestinationPlan();
              }
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Departing from" htmlFor="planner-origin-input">
                <input
                  id="planner-origin-input"
                  type="text"
                  value={originCity}
                  onChange={(e) => setOriginCity(e.target.value)}
                  placeholder="e.g. Bengaluru, Delhi"
                  className="rf-focus h-10 w-full rounded-md border border-border-subtle bg-surface px-3 text-xs text-ink"
                />
              </Field>

              {planningMode === "DESTINATION_FIRST" ? (
                <>
                  <Field label="Indian destination" htmlFor="planner-destination-select">
                    <select
                      id="planner-destination-select"
                      value={destinationSlug}
                      onChange={(e) => {
                        setDestinationSlug(e.target.value);
                        setSelectedHotelId(null);
                        setSelectedTransportId(null);
                      }}
                      className="rf-focus h-10 w-full rounded-md border border-border-subtle bg-surface px-3 text-xs text-ink"
                    >
                      {destinationOptions.map((option) => (
                        <option key={option.slug} value={option.slug}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Depart" htmlFor="planner-start-date">
                      <input
                        id="planner-start-date"
                        type="date"
                        value={startDate}
                        min={todayIso || undefined}
                        onChange={(e) => {
                          const next = e.target.value;
                          setCustomStartDate(next);
                          if (next && (!endDate || endDate <= next)) {
                            setCustomEndDate(addDaysIso(next, 3));
                          }
                        }}
                        className="rf-focus h-10 w-full rounded-md border border-border-subtle bg-surface px-2.5 text-xs text-ink tabular-nums"
                      />
                    </Field>
                    <Field label="Return" htmlFor="planner-end-date">
                      <input
                        id="planner-end-date"
                        type="date"
                        value={endDate}
                        min={startDate ? addDaysIso(startDate, 1) : todayIso || undefined}
                        onChange={(e) => setCustomEndDate(e.target.value)}
                        className="rf-focus h-10 w-full rounded-md border border-border-subtle bg-surface px-2.5 text-xs text-ink tabular-nums"
                      />
                    </Field>
                  </div>
                </>
              ) : (
                <>
                  <Field label="Stay + travel budget (INR)" htmlFor="planner-budget-inr">
                    <div className="relative">
                      <IndianRupee
                        className="pointer-events-none absolute left-2.5 top-3 h-3.5 w-3.5 text-ink-muted"
                        aria-hidden="true"
                      />
                      <input
                        id="planner-budget-inr"
                        type="number"
                        min={2000}
                        max={1000000}
                        step={500}
                        value={budgetRupees}
                        onChange={(e) => setBudgetRupees(Number(e.target.value) || 2000)}
                        className="rf-focus h-10 w-full rounded-md border border-border-subtle bg-surface pl-7 pr-3 text-xs text-ink tabular-nums"
                      />
                    </div>
                  </Field>

                  <Field label="Nights" htmlFor="planner-budget-nights">
                    <select
                      id="planner-budget-nights"
                      value={budgetNights}
                      onChange={(e) => setBudgetNights(Number(e.target.value))}
                      className="rf-focus h-10 w-full rounded-md border border-border-subtle bg-surface px-3 text-xs text-ink tabular-nums"
                    >
                      {[2, 3, 4, 5, 6, 7, 10].map((n) => (
                        <option key={n} value={n}>
                          {n} nights ({n + 1} days)
                        </option>
                      ))}
                    </select>
                  </Field>
                </>
              )}

              <div className="grid grid-cols-2 gap-2 items-end">
                <Field label="Travelers" htmlFor="planner-travelers-count">
                  <select
                    id="planner-travelers-count"
                    value={travelersCount}
                    onChange={(e) => setTravelersCount(Number(e.target.value))}
                    className="rf-focus h-10 w-full rounded-md border border-border-subtle bg-surface px-2.5 text-xs text-ink tabular-nums"
                  >
                    {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? "Adult" : "Travelers"}
                      </option>
                    ))}
                  </select>
                </Field>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={planningBusy}
                  loadingText="Planning..."
                  className="h-10 w-full"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {planningMode === "BUDGET_FIRST" ? "Find Trips" : "Build Plan"}
                  </span>
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-ink-muted mr-1">Hubs:</span>
                {ORIGIN_HUB_CITIES.slice(0, 6).map((city) => (
                  <button
                    key={city}
                    type="button"
                    onClick={() => setOriginCity(city)}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-[11px] transition-colors cursor-pointer",
                      originCity.toLowerCase() === city.toLowerCase()
                        ? "border-brand/40 bg-sage font-semibold text-sage-fg"
                        : "border-border-subtle bg-surface text-ink-muted hover:text-ink"
                    )}
                  >
                    {city}
                  </button>
                ))}

                {planningMode === "BUDGET_FIRST"
                  ? BUDGET_PRESETS.map((preset) => (
                      <button
                        key={preset.inr}
                        type="button"
                        onClick={() => setBudgetRupees(preset.inr)}
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 text-[11px] tabular-nums transition-colors cursor-pointer",
                          budgetRupees === preset.inr
                            ? "border-brand/40 bg-sage font-semibold text-sage-fg"
                            : "border-border-subtle bg-surface text-ink-muted hover:text-ink"
                        )}
                      >
                        {preset.label}
                      </button>
                    ))
                  : null}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  aria-label="Stay comfort tier"
                  value={stayTierOverride}
                  onChange={(e) => {
                    setStayTierOverride(e.target.value as "" | StayTierCode);
                    setSelectedHotelId(null);
                  }}
                  className="h-8 rounded-md border border-border-subtle bg-surface px-2 text-[11px] text-ink"
                >
                  <option value="">Stay: Profile / Balanced</option>
                  <option value="BUDGET">Stay: Budget</option>
                  <option value="BALANCED">Stay: Balanced</option>
                  <option value="COMFORT">Stay: Comfort</option>
                </select>

                <select
                  aria-label="Preferred transport mode"
                  value={transportOverride}
                  onChange={(e) => {
                    setTransportOverride(e.target.value as "" | PlannerTransportMode);
                    setSelectedTransportId(null);
                  }}
                  className="h-8 rounded-md border border-border-subtle bg-surface px-2 text-[11px] text-ink"
                >
                  <option value="">Transit: Any mode</option>
                  <option value="TRAIN">Transit: Train</option>
                  <option value="FLIGHT">Transit: Flight</option>
                  <option value="BUS">Transit: Bus</option>
                </select>

                {planningMode === "DESTINATION_FIRST" ? (
                  <select
                    aria-label="Trip pace"
                    value={paceOverride}
                    onChange={(e) => setPaceOverride(e.target.value as "" | TripPaceCode)}
                    className="h-8 rounded-md border border-border-subtle bg-surface px-2 text-[11px] text-ink"
                  >
                    <option value="">Pace: Profile / Balanced</option>
                    <option value="RELAXED">Pace: Relaxed</option>
                    <option value="BALANCED">Pace: Balanced</option>
                    <option value="FAST">Pace: Active</option>
                  </select>
                ) : (
                  <>
                    <select
                      aria-label="Season month filter"
                      value={budgetMonth}
                      onChange={(e) =>
                        setBudgetMonth(e.target.value as "" | BestMonthCode)
                      }
                      className="h-8 rounded-md border border-border-subtle bg-surface px-2 text-[11px] text-ink"
                    >
                      <option value="">Any Month</option>
                      {MONTH_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Destination category filter"
                      value={budgetCategory}
                      onChange={(e) =>
                        setBudgetCategory(e.target.value as "" | DestinationCategoryCode)
                      }
                      className="h-8 rounded-md border border-border-subtle bg-surface px-2 text-[11px] text-ink"
                    >
                      {CATEGORY_FILTER_OPTIONS.map((opt) => (
                        <option key={opt.value || "all"} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="India region filter"
                      value={budgetRegion}
                      onChange={(e) =>
                        setBudgetRegion(e.target.value as "" | IndiaRegionCode)
                      }
                      className="h-8 rounded-md border border-border-subtle bg-surface px-2 text-[11px] text-ink"
                    >
                      {REGION_FILTER_OPTIONS.map((opt) => (
                        <option key={opt.value || "all"} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {planningError ? (
        <ErrorState
          title="Could not build your trip plan"
          message={planningError}
          onRetry={() => {
            if (planningMode === "BUDGET_FIRST") {
              void executeBudgetMatch();
            } else {
              void executeDestinationPlan();
            }
          }}
        />
      ) : null}

      {/* Loading Skeletons */}
      {planningBusy ? (
        <div
          className="grid grid-cols-1 gap-6 lg:grid-cols-12"
          role="status"
          aria-label="Preparing your trip plan"
        >
          <div className="space-y-4 lg:col-span-7">
            <Skeleton className="h-44 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
          <div className="space-y-4 lg:col-span-5">
            <Skeleton className="h-96 w-full" />
          </div>
        </div>
      ) : null}

      {/* Budget-First Results Section */}
      {!planningBusy && planningMode === "BUDGET_FIRST" ? (
        budgetResult ? (
          <section aria-labelledby="budget-results-heading" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  id="budget-results-heading"
                  className="font-display text-2xl font-bold tracking-tight text-ink"
                >
                  Trips within your budget
                </h2>
                <p className="text-xs text-ink-muted tabular-nums">
                  {budgetResult.withinBudgetCount} destinations across India fit within{" "}
                  {formatInrFromPaise(budgetResult.budgetPaise)} from{" "}
                  {budgetResult.originCity} for {budgetResult.nights} nights ·{" "}
                  {budgetResult.travelersCount} travelers (stay + intercity travel).
                </p>
              </div>
              <Badge variant="sage" className="tabular-nums">
                Showing {budgetResult.recommendations.length} top matches
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {budgetResult.recommendations.map((rec) => (
                <Card
                  key={rec.destination.slug}
                  className="flex flex-col overflow-hidden p-0"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted-surface">
                    <DestinationPhoto
                      src={rec.destination.imageUrl}
                      alt={`${rec.destination.name}, ${rec.destination.state}`}
                      name={rec.destination.name}
                      state={rec.destination.state}
                      sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
                    />
                    <div className="absolute left-3 top-3">
                      <Badge
                        variant={rec.withinBudget ? "success" : "warning"}
                        className="tabular-nums shadow-xs"
                      >
                        {rec.withinBudget
                          ? `Within budget · ${formatInrFromPaise(rec.budgetDeltaPaise)} left`
                          : `~${formatInrFromPaise(Math.abs(rec.budgetDeltaPaise))} above budget`}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] font-medium text-ink-muted">
                        <span className="text-terracotta font-semibold">
                          {rec.destination.category.charAt(0) +
                            rec.destination.category.slice(1).toLowerCase()}{" "}
                          · {rec.destination.bestMonths.slice(0, 3).join(", ")}
                        </span>
                        <span>{rec.destination.state}</span>
                      </div>

                      <h3 className="font-display text-xl font-bold text-ink">
                        {rec.destination.name}
                      </h3>

                      <p className="text-xs leading-relaxed text-ink-muted">
                        {rec.whyRecommended}
                      </p>

                      <div className="flex flex-wrap gap-1.5">
                        {rec.highlights.map((tag) => (
                          <Badge key={tag} variant="neutral">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-3 border-t border-border-subtle pt-3">
                      <div className="space-y-1 text-xs tabular-nums">
                        <div className="flex items-center justify-between font-bold text-ink">
                          <span>Est. Stay + Transit</span>
                          <span>
                            {formatInrFromPaise(rec.estimate.estStayTravelPaise)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-ink-muted">
                          <span>
                            Stay ({formatInrFromPaise(rec.estimate.staySubtotalPaise)}) +{" "}
                            {rec.estimate.sampleTransport.mode.toLowerCase()} (
                            {formatInrFromPaise(rec.estimate.transportSubtotalPaise)})
                          </span>
                          <span>Sample rates</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          className="flex-1"
                          onClick={() =>
                            void handleSelectBudgetDestination(rec.destination.slug)
                          }
                        >
                          Build Day-by-Day Plan →
                        </Button>
                        <Link
                          href={`/destinations/${rec.destination.slug}`}
                          className={buttonClasses({ variant: "outline", size: "sm" })}
                        >
                          Guide
                        </Link>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        ) : (
          <EmptyState
            icon={<Wallet className="h-5 w-5" />}
            title="Find Indian trips tailored to your budget"
            description="Enter your departure city, target stay-and-travel budget, and trip duration above to explore matching places across India."
            action={
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => void executeBudgetMatch()}
              >
                Explore Matching Trips
              </Button>
            }
          />
        )
      ) : null}

      {/* Destination-First Studio + Refine Your Trip */}
      {!planningBusy && planningMode === "DESTINATION_FIRST" ? (
        generatedPlan ? (
          <section className="space-y-5">
            {/* Mobile Section Switcher */}
            <div
              role="tablist"
              aria-label="Mobile trip sections"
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
              {/* Left Column (60%): Active Destination Overview, Timeline & Budget */}
              <div className="space-y-5 lg:col-span-7">
                {/* Active Destination Banner with Prominent Save & Share */}
                <Card
                  className={cn(
                    "overflow-hidden p-0",
                    mobileTab !== "plan" && "hidden lg:block"
                  )}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-5">
                    <div className="relative aspect-[4/3] sm:aspect-auto sm:col-span-2 bg-muted-surface">
                      <DestinationPhoto
                        src={generatedPlan.destination.imageUrl}
                        alt={`${generatedPlan.destination.name}, ${generatedPlan.destination.state}`}
                        name={generatedPlan.destination.name}
                        state={generatedPlan.destination.state}
                        sizes="(min-width: 1024px) 25vw, 100vw"
                        priority
                      />
                    </div>
                    <div className="p-5 sm:col-span-3 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-terracotta">
                          {generatedPlan.destination.region} ·{" "}
                          {generatedPlan.destination.state}
                        </span>
                        <Link
                          href={`/destinations/${generatedPlan.destination.slug}`}
                          className="text-xs font-semibold text-brand hover:underline"
                        >
                          Destination Guide →
                        </Link>
                      </div>

                      <h2 className="font-display text-2xl font-bold text-ink">
                        {generatedPlan.destination.name}
                      </h2>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink-muted tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          {formatNaturalDateRange(
                            generatedPlan.startDate,
                            generatedPlan.endDate
                          )}{" "}
                          ({generatedPlan.nights} nights)
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
                          {generatedPlan.travelersCount} travelers from{" "}
                          {generatedPlan.originCity}
                        </span>
                      </div>

                      <p className="text-xs leading-relaxed text-ink-muted">
                        {generatedPlan.recommendationReason}
                      </p>

                      {/* Prominent Save Trip & Share Trip actions */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button
                          type="button"
                          variant={savedTripId ? "secondary" : "primary"}
                          size="sm"
                          isLoading={tripActionBusy || draftBusy}
                          loadingText="Saving..."
                          onClick={() => void handleSaveTripAction()}
                        >
                          <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {savedTripId
                              ? "Saved to My Trips"
                              : user
                                ? "Save Trip"
                                : "Save Temporary Draft"}
                          </span>
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={tripActionBusy}
                          onClick={() => void handleShareTripAction()}
                        >
                          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{shareToken ? "Shared Link Ready" : "Share Trip"}</span>
                        </Button>

                        {savedTripId ? (
                          <Link
                            href={`/trips/${savedTripId}`}
                            className={buttonClasses({ variant: "ghost", size: "sm" })}
                          >
                            Open Saved Trip →
                          </Link>
                        ) : null}
                      </div>

                      {tripActionFeedback ? (
                        <div className="rounded-md border border-success/35 bg-success-bg px-3 py-2 text-[11px] font-medium text-success">
                          {tripActionFeedback}
                        </div>
                      ) : null}

                      {tripActionError ? (
                        <div className="rounded-md border border-danger/35 bg-danger-bg px-3 py-2 text-[11px] font-medium text-danger">
                          {tripActionError}
                        </div>
                      ) : null}

                      {shareUrlPath ? (
                        <div className="rounded-md border border-border-subtle bg-muted-surface p-2.5 space-y-2 text-[11px]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-ink">
                              Privacy-safe share link
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleRevokeShareAction()}
                              className="text-danger hover:underline cursor-pointer"
                            >
                              Revoke link
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <code className="flex-1 truncate rounded bg-surface px-2 py-1 text-[11px] text-ink-muted border border-border-subtle">
                              {shareUrlPath}
                            </code>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                const fullUrl =
                                  typeof window !== "undefined"
                                    ? `${window.location.origin}${shareUrlPath}`
                                    : shareUrlPath;
                                void navigator.clipboard?.writeText(fullUrl);
                                setCopiedShareUrl(true);
                                window.setTimeout(() => setCopiedShareUrl(false), 2000);
                              }}
                            >
                              {copiedShareUrl ? (
                                <Check className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <Copy className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>{copiedShareUrl ? "Copied" : "Copy"}</span>
                            </Button>
                            <Link
                              href={shareUrlPath}
                              className={buttonClasses({ variant: "ghost", size: "sm" })}
                            >
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </Link>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </Card>

                {/* Your day-by-day plan */}
                <Card className={cn(mobileTab !== "plan" && "hidden lg:block")}>
                  <CardHeader className="space-y-3 border-b border-border-subtle pb-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-lg">Your day-by-day plan</CardTitle>
                        <CardDescription>
                          Built around local highlights. Reorder stops, add places worth
                          exploring, or refine your trip on the right before saving.
                        </CardDescription>
                      </div>
                      <Badge variant="sage" className="tabular-nums">
                        {activeDays.length} Days
                      </Badge>
                    </div>

                    <div
                      role="tablist"
                      aria-label="Trip days"
                      className="flex flex-wrap gap-1.5"
                    >
                      {activeDays.map((day) => (
                        <button
                          key={day.dayNumber}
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
                        <h3 className="font-display text-base font-bold text-ink">
                          {currentDay.theme}
                        </h3>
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
                            id: `day-${currentDay.dayNumber}-stop-${idx}`,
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
                              title={`Day ${currentDay.dayNumber} in ${generatedPlan.destination.name}`}
                              pins={dayPins}
                              selectedPinId={
                                selectedStopIndex !== null
                                  ? `day-${currentDay.dayNumber}-stop-${selectedStopIndex}`
                                  : null
                              }
                              onSelectPin={(pinId) => {
                                const parsed = Number(pinId.split("-stop-")[1]);
                                if (Number.isInteger(parsed)) {
                                  setSelectedStopIndex(parsed);
                                }
                              }}
                              showSequencePolyline
                              roadRoute={dayRoadRoute}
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
                                    <ExternalLink
                                      className="h-3 w-3"
                                      aria-hidden="true"
                                    />
                                  </a>
                                ) : null
                              }
                            />
                          </div>
                        );
                      })()}

                      {curatedSpots.length > 0
                        ? (() => {
                            const unscheduledSpots = curatedSpots.filter(
                              (s) => !isSpotScheduledAnywhere(activeDays, s)
                            );
                            const effectiveSelection = unscheduledSpots.some(
                              (s) => s.slug === spotToAddSlug
                            )
                              ? spotToAddSlug
                              : (unscheduledSpots[0]?.slug ?? spotToAddSlug);
                            return (
                              <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-4">
                                <select
                                  aria-label="Add recommended stop to current day"
                                  value={effectiveSelection}
                                  onChange={(e) => setSpotToAddSlug(e.target.value)}
                                  disabled={unscheduledSpots.length === 0}
                                  className="h-9 flex-1 min-w-44 rounded-md border border-border-subtle bg-surface px-2.5 text-xs text-ink disabled:opacity-60"
                                >
                                  {curatedSpots.map((spot) => {
                                    const scheduled = isSpotScheduledAnywhere(
                                      activeDays,
                                      spot
                                    );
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
                                  disabled={unscheduledSpots.length === 0}
                                  onClick={() =>
                                    handleAddCuratedSpot(
                                      currentDay.dayNumber,
                                      effectiveSelection
                                    )
                                  }
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>
                                    {unscheduledSpots.length === 0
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

                <div
                  className={cn(mobileTab !== "budget" && "hidden lg:block", "space-y-3")}
                >
                  {selectedHotelId ||
                  selectedTransportId ||
                  initialSelectedHotelName ||
                  initialSelectedTransportName ? (
                    <div className="rounded-lg border border-brand/25 bg-surface px-4 py-2.5 text-xs text-ink">
                      <span className="font-semibold text-brand">
                        Matched from Discovery:
                      </span>{" "}
                      {[
                        generatedPlan.budgetBreakdown.sampleHotel.name ||
                          initialSelectedHotelName,
                        generatedPlan.budgetBreakdown.sampleTransport.carrierName ||
                          initialSelectedTransportName,
                      ]
                        .filter(Boolean)
                        .join(" · ")}{" "}
                      (exact selection applied and recalculated on server).
                    </div>
                  ) : null}
                  <BudgetBreakdownCard
                    estimate={generatedPlan.budgetBreakdown}
                    targetBudgetPaise={
                      budgetResult ? budgetResult.budgetPaise : undefined
                    }
                    discoverHref={`/discover?destination=${encodeURIComponent(
                      generatedPlan.destination.slug
                    )}&origin=${encodeURIComponent(originCity)}&start=${encodeURIComponent(
                      startDate
                    )}&end=${encodeURIComponent(endDate)}&travelers=${travelersCount}${
                      generatedPlan.budgetBreakdown.sampleHotel.id
                        ? `&hotelId=${encodeURIComponent(generatedPlan.budgetBreakdown.sampleHotel.id)}`
                        : ""
                    }${
                      generatedPlan.budgetBreakdown.sampleTransport.id
                        ? `&transportId=${encodeURIComponent(generatedPlan.budgetBreakdown.sampleTransport.id)}`
                        : ""
                    }`}
                  />

                  <WeatherSummaryCard
                    slug={generatedPlan.destination.slug}
                    destinationName={generatedPlan.destination.name}
                    startDate={startDate}
                    endDate={endDate}
                    compact
                  />
                </div>
              </div>

              {/* Right Column (40%): Sticky Refine Your Trip + Places Worth Exploring */}
              <div className="space-y-5 lg:col-span-5 lg:sticky lg:top-20">
                <div className={cn(mobileTab !== "copilot" && "hidden lg:block")}>
                  <CopilotPanel
                    destinationName={generatedPlan.destination.name}
                    days={activeDays}
                    hasGeneratedPlan={activeDays.length > 0}
                    busy={copilotBusy}
                    error={copilotError}
                    messages={copilotMessages}
                    pendingProposal={pendingProposal}
                    onSendInstruction={handleCopilotSend}
                    onApplyProposal={handleApplyProposal}
                    onDismissProposal={handleDismissProposal}
                    onClearError={() => setCopilotError(null)}
                  />
                </div>

                {curatedSpots.length > 0 ? (
                  <Card className={cn(mobileTab !== "budget" && "hidden lg:block")}>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">
                        Places worth exploring ({curatedSpots.length})
                      </CardTitle>
                      <CardDescription>
                        Handpicked attractions around {generatedPlan.destination.name} you
                        can add to any day.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2.5">
                      {curatedSpots.slice(0, 5).map((spot) => (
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
          </section>
        ) : (
          <EmptyState
            icon={<Compass className="h-5 w-5" />}
            title="Ready to map out your trip plan"
            description="Pick your departure city, destination, and upcoming travel dates above, then click Build Plan to create a day-by-day trip plan and budget estimate."
            action={
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => void executeDestinationPlan()}
              >
                Build{" "}
                {destinationOptions
                  .find((d) => d.slug === destinationSlug)
                  ?.label.split(",")[0] ?? "Sample"}{" "}
                Trip Plan
              </Button>
            }
          />
        )
      ) : null}

      {/* Guest Draft Continuity / Workspace Drafts */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                {user
                  ? `${user.displayName}'s Saved & Claimed Drafts`
                  : "Temporary Browser Drafts"}
              </CardTitle>
              <CardDescription>
                {user
                  ? "View, reopen, rename, or share all saved trip plans inside My Trips."
                  : "Save a temporary 48-hour draft while browsing as a guest, then sign in anytime to keep it permanently."}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {user ? (
                <Link
                  href="/trips"
                  className={buttonClasses({ variant: "outline", size: "sm" })}
                >
                  Open My Trips →
                </Link>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    isLoading={draftBusy}
                    loadingText="Saving draft..."
                    onClick={() => void handleSaveGuestDraft()}
                  >
                    Save Temporary Draft
                  </Button>
                  <Link
                    href="/login?returnTo=/plan"
                    className={buttonClasses({ variant: "primary", size: "sm" })}
                  >
                    Sign in to save trips
                  </Link>
                </>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {draftFeedback ? (
            <div className="rounded-md border border-success/35 bg-success-bg px-3 py-2 text-xs font-medium text-success">
              {draftFeedback}
            </div>
          ) : null}
          {draftError ? (
            <div className="rounded-md border border-danger/35 bg-danger-bg px-3 py-2 text-xs font-medium text-danger">
              {draftError}
            </div>
          ) : null}

          {drafts.length === 0 ? (
            <p className="text-xs text-ink-muted">
              {user
                ? "Your saved plans live in My Trips."
                : "No temporary drafts saved in this browser yet."}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {drafts.map((draft) => (
                <div
                  key={draft.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-muted-surface px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-ink truncate">
                      {draft.destination.name}, {draft.destination.state}
                    </div>
                    <div className="text-[11px] text-ink-muted tabular-nums">
                      From {draft.originCity} · {draft.nights} nights ·{" "}
                      {draft.travelersCount} travelers
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-semibold text-ink tabular-nums">
                      {formatInrFromPaise(draft.estStayTravelPaise)}
                    </div>
                    <div className="text-[10px] text-ink-muted uppercase">
                      {draft.planningMode === "BUDGET_FIRST" ? "Budget" : "Dest"}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
