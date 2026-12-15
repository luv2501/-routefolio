"use client";

import {
  ArrowLeftRight,
  ArrowRight,
  BedDouble,
  Building2,
  Bus,
  Check,
  Clock,
  Compass,
  Filter,
  GitCompareArrows,
  Info,
  Map as MapIcon,
  MapPin,
  Plane,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  TrainFront,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import React from "react";
import { OsmHotelReferencesList } from "@/components/destinations/OsmHotelReferencesList";
import { DestinationPhoto } from "@/components/destinations/DestinationPhoto";
import { LazyRoutefolioMap, type MapPinItem } from "@/components/maps/LazyRoutefolioMap";
import {
  useRoadRouteOverlay,
  type RoadWaypointInput,
} from "@/components/maps/useRoadRouteOverlay";
import { buildGoogleMapsPlaceUrl, isValidIndiaCoord } from "@/lib/maps";
import {
  Badge,
  Button,
  buttonClasses,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EmptyState,
  ErrorState,
  Eyebrow,
  Field,
  Skeleton,
} from "@/components/ui";
import { formatInrFromPaise } from "@/lib/auth/types";
import { fetchDestinations } from "@/lib/destinations-api";
import {
  computeDiscoveryQuoteBff,
  fetchDiscoveryHotelDetailBff,
  fetchDiscoveryHotelsBff,
  fetchDiscoveryTransportDetailBff,
  fetchDiscoveryTransportsBff,
  formatStayTierLabel,
  formatTransportDuration,
  formatTransportModeLabel,
  type DiscoveryHotelDetail,
  type DiscoveryHotelItem,
  type DiscoveryQuoteResponse,
  type DiscoveryTabMode,
  type DiscoveryTransportDetail,
  type DiscoveryTransportItem,
  type DiscoveryTransportMode,
  type HotelSortOption,
  type OsmHotelReference,
  type StayTierCode,
  type TransportSortOption,
} from "@/lib/discovery-api";
import { ORIGIN_HUB_CITIES } from "@/lib/featured-destinations";
import { addDaysIso, ISO_DATE_RE, useTodayIso } from "@/lib/planner-dates";
import { updateOwnedTripBff } from "@/lib/trips-api";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 12;

const HOTEL_RATE_CEILINGS: Array<{ label: string; paise: number | null }> = [
  { label: "No price limit", paise: null },
  { label: "Up to ₹3,000 / night", paise: 300_000 },
  { label: "Up to ₹6,000 / night", paise: 600_000 },
  { label: "Up to ₹10,000 / night", paise: 1_000_000 },
];

const TRANSPORT_FARE_CEILINGS: Array<{ label: string; paise: number | null }> = [
  { label: "No price limit", paise: null },
  { label: "Up to ₹2,000 / person", paise: 200_000 },
  { label: "Up to ₹5,000 / person", paise: 500_000 },
  { label: "Up to ₹10,000 / person", paise: 1_000_000 },
];

function buildTransportGatewayPins(tr: DiscoveryTransportItem): MapPinItem[] {
  const pins: MapPinItem[] = [];
  if (tr.originCoords && isValidIndiaCoord(tr.originCoords.lat, tr.originCoords.lng)) {
    pins.push({
      id: `origin-${tr.id}`,
      lat: tr.originCoords.lat,
      lng: tr.originCoords.lng,
      label:
        tr.originCode && tr.mode !== "BUS"
          ? `${tr.originCity} (${tr.originCode})`
          : tr.originCity,
      sublabel: tr.originTerminal
        ? `Origin hub · ${tr.originTerminal}`
        : `Departure city (${tr.originCity})`,
      badge: tr.originCode && tr.mode !== "BUS" ? tr.originCode : "Orig",
      kind: "origin",
      googleMapsUrl: buildGoogleMapsPlaceUrl({
        lat: tr.originCoords.lat,
        lng: tr.originCoords.lng,
        query: tr.originTerminal ?? tr.originCity,
      }),
    });
  }

  const destCoordsValid = isValidIndiaCoord(tr.destination.lat, tr.destination.lng);
  const arrivalCoordsValid =
    tr.arrivalCoords && isValidIndiaCoord(tr.arrivalCoords.lat, tr.arrivalCoords.lng);

  const arrivalDiffersFromDest =
    arrivalCoordsValid &&
    destCoordsValid &&
    (Math.abs(tr.arrivalCoords!.lat - tr.destination.lat) > 0.05 ||
      Math.abs(tr.arrivalCoords!.lng - tr.destination.lng) > 0.05);

  if (arrivalCoordsValid && tr.arrivalCoords) {
    pins.push({
      id: `arrival-${tr.id}`,
      lat: tr.arrivalCoords.lat,
      lng: tr.arrivalCoords.lng,
      label:
        tr.arrivalCode && tr.mode !== "BUS"
          ? `${tr.arrivalCity ?? tr.destination.name} (${tr.arrivalCode})`
          : (tr.arrivalCity ?? tr.destination.name),
      sublabel: [
        arrivalDiffersFromDest ? "Arrival gateway" : "Destination terminal",
        tr.arrivalTerminal,
        tr.onwardTransferNote,
      ]
        .filter(Boolean)
        .join(" · "),
      badge: tr.arrivalCode && tr.mode !== "BUS" ? tr.arrivalCode : "Hub",
      kind: arrivalDiffersFromDest ? "gateway" : "destination",
      googleMapsUrl: buildGoogleMapsPlaceUrl({
        lat: tr.arrivalCoords.lat,
        lng: tr.arrivalCoords.lng,
        query: tr.arrivalTerminal ?? tr.arrivalCity ?? tr.destination.name,
      }),
    });
  }

  if (destCoordsValid && (!arrivalCoordsValid || arrivalDiffersFromDest)) {
    pins.push({
      id: `dest-${tr.id}`,
      lat: tr.destination.lat,
      lng: tr.destination.lng,
      label: `${tr.destination.name}, ${tr.destination.state}`,
      sublabel: tr.onwardTransferNote
        ? `Tourist destination · ${tr.onwardTransferNote}`
        : `Tourist destination center`,
      badge: "Dest",
      kind: "destination",
      googleMapsUrl: buildGoogleMapsPlaceUrl({
        lat: tr.destination.lat,
        lng: tr.destination.lng,
        query: `${tr.destination.name}, ${tr.destination.state}`,
      }),
    });
  }

  return pins;
}

function parseTabParam(raw: string | null): DiscoveryTabMode {
  switch ((raw ?? "").trim().toLowerCase()) {
    case "flights":
    case "flight":
      return "FLIGHT";
    case "trains":
    case "train":
      return "TRAIN";
    case "buses":
    case "bus":
      return "BUS";
    default:
      return "STAYS";
  }
}

function tabToQueryValue(tab: DiscoveryTabMode): string {
  switch (tab) {
    case "FLIGHT":
      return "flights";
    case "TRAIN":
      return "trains";
    case "BUS":
      return "buses";
    case "STAYS":
    default:
      return "stays";
  }
}

function modeIcon(mode: DiscoveryTransportMode, className = "h-4 w-4") {
  switch (mode) {
    case "FLIGHT":
      return <Plane className={className} aria-hidden="true" />;
    case "TRAIN":
      return <TrainFront className={className} aria-hidden="true" />;
    case "BUS":
      return <Bus className={className} aria-hidden="true" />;
  }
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
  for (let p = windowStart; p <= windowEnd; p += 1) pages.push(p);
  if (windowEnd < totalPages - 1) pages.push("ellipsis");
  pages.push(totalPages);
  return pages;
}

function daysBetweenIso(startIso: string, endIso: string): number {
  if (!ISO_DATE_RE.test(startIso) || !ISO_DATE_RE.test(endIso)) return 3;
  const start = new Date(`${startIso}T00:00:00Z`).getTime();
  const end = new Date(`${endIso}T00:00:00Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 3;
  return Math.round((end - start) / 86_400_000);
}

function clampTripDates(
  todayIso: string,
  candidateStart: string,
  candidateEnd: string
): { startDate: string; endDate: string } {
  const safeStart =
    !ISO_DATE_RE.test(candidateStart) || (todayIso && candidateStart < todayIso)
      ? todayIso
      : candidateStart;
  const minEnd = addDaysIso(safeStart, 1);
  const maxEnd = addDaysIso(safeStart, 14);
  let safeEnd = candidateEnd;
  if (!ISO_DATE_RE.test(safeEnd) || safeEnd <= safeStart) {
    safeEnd = minEnd;
  } else if (maxEnd && safeEnd > maxEnd) {
    safeEnd = maxEnd;
  }
  return { startDate: safeStart, endDate: safeEnd };
}

function DiscoveryCardSkeleton() {
  return (
    <Card className="overflow-hidden">
      <div className="aspect-[16/9] w-full bg-[var(--skeleton-bg)] animate-pulse" />
      <CardContent className="space-y-3 pt-4">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <div className="flex gap-2 pt-1">
          <Skeleton className="h-6 w-16" />
          <Skeleton className="h-6 w-20" />
        </div>
        <div className="flex items-center justify-between border-t border-border-subtle pt-3">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-8 w-28" />
        </div>
      </CardContent>
    </Card>
  );
}

export function DiscoverWorkspaceClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const resultsTopRef = React.useRef<HTMLDivElement | null>(null);

  const initialTab = parseTabParam(searchParams.get("tab"));
  const initialDestSlug = (searchParams.get("destination") ?? "").trim().toLowerCase();
  const initialOrigin = (searchParams.get("origin") ?? "").trim();
  const initialTripId = (searchParams.get("tripId") ?? "").trim() || null;
  const initialHotelIdParam = (searchParams.get("hotelId") ?? "").trim() || null;
  const initialTransportIdParam = (searchParams.get("transportId") ?? "").trim() || null;
  const parsedTravelers = Number(searchParams.get("travelers"));
  const initialTravelers =
    Number.isInteger(parsedTravelers) && parsedTravelers >= 1 && parsedTravelers <= 8
      ? parsedTravelers
      : 2;

  const todayIso = useTodayIso();
  const defaultStart = todayIso ? addDaysIso(todayIso, 14) : "";
  const defaultEnd = todayIso ? addDaysIso(todayIso, 17) : "";

  const urlStartParam = searchParams.get("start") ?? "";
  const urlEndParam = searchParams.get("end") ?? "";
  const [customStartDate, setCustomStartDate] = React.useState<string | null>(
    /^\d{4}-\d{2}-\d{2}$/.test(urlStartParam) ? urlStartParam : null
  );
  const [customEndDate, setCustomEndDate] = React.useState<string | null>(
    /^\d{4}-\d{2}-\d{2}$/.test(urlEndParam) ? urlEndParam : null
  );

  const startDate = customStartDate ?? defaultStart;
  const endDate = customEndDate ?? defaultEnd;
  const computedNights = React.useMemo(() => {
    if (!startDate || !endDate) return 3;
    const diff = daysBetweenIso(startDate, endDate);
    if (diff < 1) return 1;
    if (diff > 14) return 14;
    return diff;
  }, [startDate, endDate]);

  // Core Discovery Workspace Filters
  const [activeTab, setActiveTab] = React.useState<DiscoveryTabMode>(initialTab);
  const [destinationSlug, setDestinationSlug] = React.useState(initialDestSlug);
  const [originCity, setOriginCity] = React.useState(initialOrigin);
  const [searchInput, setSearchInput] = React.useState("");
  const [debouncedQuery, setDebouncedQuery] = React.useState("");
  const [travelers, setTravelers] = React.useState(initialTravelers);
  const [roundTrip, setRoundTrip] = React.useState(true);
  const [page, setPage] = React.useState(1);

  // Stay-specific filters
  const [stayTier, setStayTier] = React.useState<StayTierCode | "">("");
  const [maxNightlyPaise, setMaxNightlyPaise] = React.useState<number | null>(null);
  const [selectedAmenities, setSelectedAmenities] = React.useState<string[]>([]);
  const [hotelSort, setHotelSort] = React.useState<HotelSortOption>("price_asc");

  // Transport-specific filters
  const [maxFarePaise, setMaxFarePaise] = React.useState<number | null>(null);
  const [transportSort, setTransportSort] =
    React.useState<TransportSortOption>("price_asc");

  // Catalog metadata
  const [destinationOptions, setDestinationOptions] = React.useState<
    Array<{ slug: string; name: string; state: string }>
  >([]);
  const [availableAmenities, setAvailableAmenities] = React.useState<string[]>([]);
  const [availableOrigins, setAvailableOrigins] = React.useState<string[]>([
    ...ORIGIN_HUB_CITIES,
  ]);
  const [modeCounts, setModeCounts] = React.useState<
    Record<DiscoveryTransportMode, number>
  >({
    FLIGHT: 0,
    TRAIN: 0,
    BUS: 0,
  });
  const [modeCountsReady, setModeCountsReady] = React.useState(false);

  // Listing Results State
  const [hotelItems, setHotelItems] = React.useState<DiscoveryHotelItem[]>([]);
  const [realHotelReferences, setRealHotelReferences] = React.useState<
    OsmHotelReference[]
  >([]);
  const [transportItems, setTransportItems] = React.useState<DiscoveryTransportItem[]>(
    []
  );
  const [totalCount, setTotalCount] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(0);
  const [savingToTripBusy, setSavingToTripBusy] = React.useState(false);
  const [showGatewayMap, setShowGatewayMap] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [retryNonce, setRetryNonce] = React.useState(0);
  const [mobileFiltersOpen, setMobileFiltersOpen] = React.useState(false);

  // Selection, Quote & Compare State
  const [selectedHotel, setSelectedHotel] = React.useState<DiscoveryHotelItem | null>(
    null
  );
  const [selectedTransport, setSelectedTransport] =
    React.useState<DiscoveryTransportItem | null>(null);
  const [activeQuote, setActiveQuote] = React.useState<DiscoveryQuoteResponse | null>(
    null
  );
  const [quoteBusy, setQuoteBusy] = React.useState(false);
  const [quoteError, setQuoteError] = React.useState<string | null>(null);

  const [compareHotels, setCompareHotels] = React.useState<DiscoveryHotelItem[]>([]);
  const [compareTransports, setCompareTransports] = React.useState<
    DiscoveryTransportItem[]
  >([]);
  const [compareModalType, setCompareModalType] = React.useState<
    "HOTEL" | "TRANSPORT" | null
  >(null);

  // Detail Modal State
  const [detailTarget, setDetailTarget] = React.useState<{
    kind: "HOTEL" | "TRANSPORT";
    id: string;
  } | null>(null);
  const [hotelDetail, setHotelDetail] = React.useState<DiscoveryHotelDetail | null>(null);
  const [transportDetail, setTransportDetail] =
    React.useState<DiscoveryTransportDetail | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [detailError, setDetailError] = React.useState<string | null>(null);

  // Debounce search text
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Hydrate exact incoming hotelId / transportId from /plan or /trips/[tripId]
  React.useEffect(() => {
    if (!initialHotelIdParam && !initialTransportIdParam) return;
    const controller = new AbortController();
    let active = true;
    async function hydrateIncomingSelections() {
      const [hRes, tRes] = await Promise.allSettled([
        initialHotelIdParam
          ? fetchDiscoveryHotelDetailBff(
              initialHotelIdParam,
              { nights: computedNights, travelers },
              controller.signal
            )
          : Promise.resolve(null),
        initialTransportIdParam
          ? fetchDiscoveryTransportDetailBff(
              initialTransportIdParam,
              { travelers, roundTrip },
              controller.signal
            )
          : Promise.resolve(null),
      ]);
      if (!active) return;
      if (hRes.status === "fulfilled" && hRes.value) {
        setSelectedHotel(hRes.value);
      }
      if (tRes.status === "fulfilled" && tRes.value) {
        setSelectedTransport(tRes.value);
      }
    }
    void hydrateIncomingSelections();
    return () => {
      active = false;
      controller.abort();
    };
    // Hydrate once on initial mount when handed off from /plan or /trips
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load 100 destination options once
  React.useEffect(() => {
    const controller = new AbortController();
    let active = true;
    async function loadDestinationChoices() {
      try {
        const res = await fetchDestinations(
          { page: 1, pageSize: 100, sort: "name_asc" },
          controller.signal
        );
        if (!active) return;
        setDestinationOptions(
          res.items.map((item) => ({
            slug: item.slug,
            name: item.name,
            state: item.state,
          }))
        );
      } catch {
        // Non-blocking fallback
      }
    }
    void loadDestinationChoices();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  // Load main stays / transport results whenever filters change
  React.useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadResults() {
      setLoading(true);
      setError(null);
      try {
        if (activeTab === "STAYS") {
          const [res, trMeta] = await Promise.all([
            fetchDiscoveryHotelsBff(
              {
                q: debouncedQuery,
                destination: destinationSlug,
                tier: stayTier,
                nights: computedNights,
                travelers,
                maxNightlyPaise,
                amenities: selectedAmenities,
                sort: hotelSort,
                page,
                pageSize: PAGE_SIZE,
              },
              controller.signal
            ),
            fetchDiscoveryTransportsBff(
              {
                q: debouncedQuery,
                destination: destinationSlug,
                origin: originCity,
                roundTrip,
                travelers,
                maxPricePaise: maxFarePaise,
                pageSize: 1,
              },
              controller.signal
            ).catch(() => null),
          ]);
          if (!active) return;
          setHotelItems(res.items);
          setRealHotelReferences(res.realHotelReferences ?? []);
          setTotalCount(res.totalCount);
          setTotalPages(res.totalPages);
          if (res.availableAmenities.length > 0) {
            setAvailableAmenities(res.availableAmenities);
          }
          if (trMeta) {
            setModeCounts(trMeta.modeCounts);
            setModeCountsReady(true);
            if (trMeta.availableOrigins.length > 0) {
              setAvailableOrigins(trMeta.availableOrigins);
            }
          }
        } else {
          const res = await fetchDiscoveryTransportsBff(
            {
              q: debouncedQuery,
              destination: destinationSlug,
              origin: originCity,
              mode: activeTab,
              roundTrip,
              travelers,
              maxPricePaise: maxFarePaise,
              sort: transportSort,
              page,
              pageSize: PAGE_SIZE,
            },
            controller.signal
          );
          if (!active) return;
          setTransportItems(res.items);
          setTotalCount(res.totalCount);
          setTotalPages(res.totalPages);
          setModeCounts(res.modeCounts);
          setModeCountsReady(true);
          if (res.availableOrigins.length > 0) {
            setAvailableOrigins(res.availableOrigins);
          }
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not load discovery options right now."
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadResults();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    activeTab,
    debouncedQuery,
    destinationSlug,
    originCity,
    stayTier,
    computedNights,
    travelers,
    maxNightlyPaise,
    selectedAmenities,
    hotelSort,
    roundTrip,
    maxFarePaise,
    transportSort,
    page,
    retryNonce,
  ]);

  // Load Detail Modal data when requested
  React.useEffect(() => {
    if (!detailTarget) return;
    const target = detailTarget;
    const controller = new AbortController();
    let active = true;

    async function loadDetail() {
      setDetailLoading(true);
      setDetailError(null);
      setHotelDetail(null);
      setTransportDetail(null);
      try {
        if (target.kind === "HOTEL") {
          const detail = await fetchDiscoveryHotelDetailBff(
            target.id,
            { nights: computedNights, travelers },
            controller.signal
          );
          if (!active) return;
          setHotelDetail(detail);
        } else {
          const detail = await fetchDiscoveryTransportDetailBff(
            target.id,
            { travelers, roundTrip },
            controller.signal
          );
          if (!active) return;
          setTransportDetail(detail);
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setDetailError(
          err instanceof Error ? err.message : "Could not load listing details."
        );
      } finally {
        if (active) setDetailLoading(false);
      }
    }

    void loadDetail();
    return () => {
      active = false;
      controller.abort();
    };
  }, [detailTarget, computedNights, travelers, roundTrip]);

  // Compute server-side selection quote whenever stay/transport/params change
  React.useEffect(() => {
    if (!selectedHotel && !selectedTransport) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    async function runQuote() {
      setQuoteBusy(true);
      setQuoteError(null);
      try {
        const quote = await computeDiscoveryQuoteBff(
          {
            hotelId: selectedHotel?.id,
            transportId: selectedTransport?.id,
            nights: computedNights,
            travelers,
            roundTrip,
          },
          controller.signal
        );
        if (!active) return;
        setActiveQuote(quote);
      } catch (err) {
        if (!active) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setQuoteError(
          err instanceof Error ? err.message : "Could not calculate live quote."
        );
      } finally {
        if (active) setQuoteBusy(false);
      }
    }

    void runQuote();
    return () => {
      active = false;
      controller.abort();
    };
  }, [selectedHotel, selectedTransport, computedNights, travelers, roundTrip]);

  const switchTab = (nextTab: DiscoveryTabMode) => {
    setActiveTab(nextTab);
    setPage(1);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tabToQueryValue(nextTab));
    router.replace(`/discover?${params.toString()}`, { scroll: false });
  };

  const handleStartDateChange = (nextStart: string) => {
    if (!todayIso) {
      setCustomStartDate(nextStart);
      return;
    }
    const clamped = clampTripDates(todayIso, nextStart, endDate || nextStart);
    setCustomStartDate(clamped.startDate);
    setCustomEndDate(clamped.endDate);
  };

  const handleEndDateChange = (nextEnd: string) => {
    if (!todayIso) {
      setCustomEndDate(nextEnd);
      return;
    }
    const clamped = clampTripDates(todayIso, startDate || todayIso, nextEnd);
    setCustomStartDate(clamped.startDate);
    setCustomEndDate(clamped.endDate);
  };

  const toggleAmenity = (amenity: string) => {
    setPage(1);
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((a) => a !== amenity) : [...prev, amenity]
    );
  };

  const toggleCompareHotel = (hotel: DiscoveryHotelItem) => {
    setCompareHotels((prev) => {
      if (prev.some((item) => item.id === hotel.id)) {
        return prev.filter((item) => item.id !== hotel.id);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), hotel];
      }
      return [...prev, hotel];
    });
  };

  const toggleCompareTransport = (transport: DiscoveryTransportItem) => {
    setCompareTransports((prev) => {
      if (prev.some((item) => item.id === transport.id)) {
        return prev.filter((item) => item.id !== transport.id);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), transport];
      }
      return [...prev, transport];
    });
  };

  const resetAllFilters = () => {
    setSearchInput("");
    setDebouncedQuery("");
    setDestinationSlug("");
    setOriginCity("");
    setStayTier("");
    setMaxNightlyPaise(null);
    setSelectedAmenities([]);
    setHotelSort("price_asc");
    setMaxFarePaise(null);
    setTransportSort("price_asc");
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(debouncedQuery) ||
    Boolean(destinationSlug) ||
    Boolean(originCity) ||
    Boolean(stayTier) ||
    maxNightlyPaise !== null ||
    selectedAmenities.length > 0 ||
    maxFarePaise !== null;

  // Build Planner / Saved Trip return URL preserving selected stay + transport + trip params
  const targetPlannerHref = React.useMemo(() => {
    const chosenDest =
      selectedHotel?.destination.slug ||
      selectedTransport?.destination.slug ||
      destinationSlug ||
      "munnar";
    const chosenOrigin = selectedTransport?.originCity || originCity || "Bengaluru";

    const qs = new URLSearchParams();
    qs.set("mode", "destination");
    qs.set("destination", chosenDest);
    qs.set("origin", chosenOrigin);
    if (startDate) qs.set("start", startDate);
    if (endDate) qs.set("end", endDate);
    qs.set("travelers", String(travelers));
    if (selectedHotel) {
      qs.set("hotelId", selectedHotel.id);
      qs.set("stayTier", selectedHotel.tier);
      qs.set("hotelCode", selectedHotel.code);
      qs.set("hotelName", selectedHotel.name);
    }
    if (selectedTransport) {
      qs.set("transportId", selectedTransport.id);
      qs.set("transport", selectedTransport.mode);
      qs.set("transportCode", selectedTransport.code);
      qs.set("transportName", selectedTransport.carrierName);
    }
    return `/plan?${qs.toString()}`;
  }, [
    selectedHotel,
    selectedTransport,
    destinationSlug,
    originCity,
    startDate,
    endDate,
    travelers,
  ]);

  const targetBookingHref = React.useMemo(() => {
    const qs = new URLSearchParams();
    if (initialTripId) qs.set("tripId", initialTripId);
    if (selectedHotel) qs.set("hotelId", selectedHotel.id);
    if (selectedTransport) qs.set("transportId", selectedTransport.id);
    if (startDate) qs.set("checkIn", startDate);
    qs.set("nights", String(computedNights));
    qs.set("travelers", String(travelers));
    qs.set("rooms", String(Math.max(1, Math.ceil(travelers / 2))));
    qs.set("roundTrip", roundTrip ? "true" : "false");
    return `/bookings/checkout?${qs.toString()}`;
  }, [
    initialTripId,
    selectedHotel,
    selectedTransport,
    startDate,
    computedNights,
    travelers,
    roundTrip,
  ]);

  const handleApplyToSavedTrip = async () => {
    if (!initialTripId) return;
    setSavingToTripBusy(true);
    setQuoteError(null);
    try {
      await updateOwnedTripBff(initialTripId, {
        selectedHotelId: selectedHotel?.id ?? undefined,
        selectedTransportId: selectedTransport?.id ?? undefined,
        originCity: selectedTransport?.originCity || originCity || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        travelersCount: travelers,
      });
      router.push(`/trips/${initialTripId}`);
    } catch (err) {
      setQuoteError(
        err instanceof Error
          ? err.message
          : "Could not apply selection to your saved trip."
      );
      setSavingToTripBusy(false);
    }
  };

  const currentCompareList = activeTab === "STAYS" ? compareHotels : compareTransports;

  const activeGatewayMapTarget =
    activeTab !== "STAYS" && showGatewayMap && transportItems.length > 0
      ? (selectedTransport ?? transportItems[0]!)
      : detailTarget?.kind === "TRANSPORT"
        ? transportDetail
        : null;

  const gatewayTransferWaypoints = React.useMemo<RoadWaypointInput[]>(() => {
    if (!activeGatewayMapTarget) return [];
    if (
      /ferry|boat|seaplane|ship/i.test(activeGatewayMapTarget.onwardTransferNote ?? "")
    ) {
      return [];
    }
    const arrival = activeGatewayMapTarget.arrivalCoords;
    const dest = activeGatewayMapTarget.destination;
    if (
      !arrival ||
      !isValidIndiaCoord(arrival.lat, arrival.lng) ||
      !isValidIndiaCoord(dest.lat, dest.lng)
    ) {
      return [];
    }
    const differs =
      Math.abs(arrival.lat - dest.lat) > 0.05 || Math.abs(arrival.lng - dest.lng) > 0.05;
    if (!differs) return [];
    return [
      {
        lat: arrival.lat,
        lng: arrival.lng,
        label: activeGatewayMapTarget.arrivalCity ?? dest.name,
      },
      { lat: dest.lat, lng: dest.lng, label: dest.name },
    ];
  }, [activeGatewayMapTarget]);

  const gatewayRoadRoute = useRoadRouteOverlay({
    destinationSlug: activeGatewayMapTarget?.destination.slug,
    waypoints: gatewayTransferWaypoints,
    enabled: gatewayTransferWaypoints.length === 2,
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      {/* Editorial Header */}
      <header className="space-y-3 border-b border-border-subtle pb-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Eyebrow>STAYS &amp; INTERCITY TRAVEL</Eyebrow>
          <Badge variant="warning" icon={<Info className="h-3.5 w-3.5" />}>
            Preview Estimates · ₹0 Real Charges
          </Badge>
        </div>

        <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              Compare stays and travel routes across India.
            </h1>
            <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
              Browse sample accommodations, flights, trains, and buses anchored to your
              destination and travel dates, compare options side by side, and carry your
              selections straight into your Trip Plan.
            </p>
          </div>

          {initialTripId ? (
            <Link
              href={`/trips/${initialTripId}`}
              className={buttonClasses({ variant: "outline", size: "sm" })}
            >
              ← Back to Saved Trip
            </Link>
          ) : null}
        </div>
      </header>

      {/* Primary Mode Tabs + Search Controls */}
      <section aria-label="Travel discovery search" className="space-y-4">
        <div
          role="tablist"
          aria-label="Travel discovery categories"
          className="inline-flex flex-wrap gap-1 rounded-xl border border-border-subtle bg-muted-surface p-1"
        >
          {(
            [
              { key: "STAYS", label: "Stays", icon: Building2 },
              { key: "FLIGHT", label: "Flights", icon: Plane },
              { key: "TRAIN", label: "Trains", icon: TrainFront },
              { key: "BUS", label: "Buses", icon: Bus },
            ] as const
          ).map(({ key, label, icon: Icon }) => {
            const selected = activeTab === key;
            const countBadge =
              key !== "STAYS" && modeCountsReady ? modeCounts[key] : null;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => switchTab(key)}
                className={cn(
                  "rf-focus inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer sm:text-sm",
                  selected
                    ? "bg-brand text-brand-fg shadow-sm"
                    : "text-ink-muted hover:text-ink hover:bg-surface/70"
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{label}</span>
                {countBadge !== null ? (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                      selected
                        ? "bg-brand-fg/20 text-brand-fg"
                        : "bg-surface text-ink-muted border border-border-subtle"
                    )}
                  >
                    {countBadge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <Card className="p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-12">
            {/* Destination Dropdown */}
            <Field
              label="Destination"
              htmlFor="discover-destination"
              className="lg:col-span-3"
            >
              <div className="relative">
                <MapPin
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <select
                  id="discover-destination"
                  value={destinationSlug}
                  onChange={(e) => {
                    setDestinationSlug(e.target.value);
                    setPage(1);
                  }}
                  className="rf-focus h-10 w-full rounded-md border border-border-subtle bg-surface pl-9 pr-3 text-sm text-ink"
                >
                  <option value="">All 100 destinations</option>
                  {destinationOptions.map((dest) => (
                    <option key={dest.slug} value={dest.slug}>
                      {dest.name}, {dest.state}
                    </option>
                  ))}
                </select>
              </div>
            </Field>

            {/* Origin City (or Keyword for Stays) */}
            {activeTab === "STAYS" ? (
              <Field
                label="Search stays or locality"
                htmlFor="discover-search"
                className="lg:col-span-3"
              >
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="discover-search"
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Hotel name, hill top, beach..."
                    className="rf-focus h-10 w-full rounded-md border border-border-subtle bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-ink-subtle"
                  />
                </div>
              </Field>
            ) : (
              <Field
                label="Departure hub"
                htmlFor="discover-origin"
                className="lg:col-span-3"
              >
                <div className="relative">
                  <Compass
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    aria-hidden="true"
                  />
                  <select
                    id="discover-origin"
                    value={originCity}
                    onChange={(e) => {
                      setOriginCity(e.target.value);
                      setPage(1);
                    }}
                    className="rf-focus h-10 w-full rounded-md border border-border-subtle bg-surface pl-9 pr-3 text-sm text-ink"
                  >
                    <option value="">Any departure city</option>
                    {availableOrigins.map((city) => (
                      <option key={city} value={city}>
                        From {city}
                      </option>
                    ))}
                  </select>
                </div>
              </Field>
            )}

            {/* Start & End Dates */}
            <Field
              label={activeTab === "STAYS" ? "Check-in" : "Depart"}
              htmlFor="discover-start"
              className="lg:col-span-2"
            >
              <input
                id="discover-start"
                type="date"
                min={todayIso || undefined}
                value={startDate}
                onChange={(e) => handleStartDateChange(e.target.value)}
                className="rf-focus h-10 w-full rounded-md border border-border-subtle bg-surface px-3 text-sm text-ink tabular-nums"
              />
            </Field>

            {activeTab === "STAYS" || roundTrip ? (
              <Field
                label={activeTab === "STAYS" ? "Check-out" : "Return"}
                htmlFor="discover-end"
                className="lg:col-span-2"
              >
                <input
                  id="discover-end"
                  type="date"
                  min={startDate ? addDaysIso(startDate, 1) : todayIso || undefined}
                  value={endDate}
                  onChange={(e) => handleEndDateChange(e.target.value)}
                  className="rf-focus h-10 w-full rounded-md border border-border-subtle bg-surface px-3 text-sm text-ink tabular-nums"
                />
              </Field>
            ) : null}

            {/* Travelers */}
            <Field
              label="Travelers"
              htmlFor="discover-travelers"
              className="lg:col-span-2"
            >
              <div className="relative">
                <Users
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <select
                  id="discover-travelers"
                  value={travelers}
                  onChange={(e) => {
                    setTravelers(Number(e.target.value));
                    setPage(1);
                  }}
                  className="rf-focus h-10 w-full rounded-md border border-border-subtle bg-surface pl-9 pr-3 text-sm text-ink tabular-nums"
                >
                  {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? "Adult" : "Travelers"}
                    </option>
                  ))}
                </select>
              </div>
            </Field>
          </div>

          {activeTab !== "STAYS" ? (
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3.5">
              <div className="relative flex-1 min-w-52 max-w-sm">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  aria-label="Filter routes by carrier or destination"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Carrier name or destination..."
                  className="rf-focus h-9 w-full rounded-md border border-border-subtle bg-surface pl-9 pr-3 text-xs text-ink placeholder:text-ink-subtle"
                />
              </div>

              <div className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-muted-surface p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setRoundTrip(true)}
                  className={cn(
                    "rf-focus rounded-md px-3 py-1.5 font-semibold transition-colors cursor-pointer",
                    roundTrip
                      ? "bg-surface text-ink shadow-xs"
                      : "text-ink-muted hover:text-ink"
                  )}
                >
                  Round-trip quote
                </button>
                <button
                  type="button"
                  onClick={() => setRoundTrip(false)}
                  className={cn(
                    "rf-focus rounded-md px-3 py-1.5 font-semibold transition-colors cursor-pointer",
                    !roundTrip
                      ? "bg-surface text-ink shadow-xs"
                      : "text-ink-muted hover:text-ink"
                  )}
                >
                  One-way quote
                </button>
              </div>
            </div>
          ) : null}
        </Card>
      </section>

      {/* Main Content: Left Filter Rail (Desktop) + Results Grid */}
      <div
        ref={resultsTopRef}
        className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12"
      >
        {/* Filter Controls */}
        <aside className="lg:col-span-3 space-y-4 lg:sticky lg:top-20">
          <div className="flex items-center justify-between lg:hidden">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
            >
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{mobileFiltersOpen ? "Hide filters" : "Filter results"}</span>
            </Button>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-xs font-semibold text-brand hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            ) : null}
          </div>

          <Card
            className={cn(
              "p-4 space-y-5",
              mobileFiltersOpen ? "block" : "hidden lg:block"
            )}
          >
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <SlidersHorizontal className="h-4 w-4 text-brand" aria-hidden="true" />
                <span>Refine options</span>
              </div>
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              ) : null}
            </div>

            {activeTab === "STAYS" ? (
              <>
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    Stay Comfort Tier
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { value: "", label: "All tiers" },
                        { value: "BUDGET", label: "Budget" },
                        { value: "BALANCED", label: "Balanced" },
                        { value: "COMFORT", label: "Comfort" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => {
                          setStayTier(opt.value);
                          setPage(1);
                        }}
                        className={cn(
                          "rf-focus rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                          stayTier === opt.value
                            ? "border-brand bg-brand text-brand-fg"
                            : "border-border-subtle bg-muted-surface text-ink-muted hover:text-ink"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="filter-max-nightly"
                    className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Maximum price per night
                  </label>
                  <select
                    id="filter-max-nightly"
                    value={maxNightlyPaise === null ? "" : String(maxNightlyPaise)}
                    onChange={(e) => {
                      setMaxNightlyPaise(e.target.value ? Number(e.target.value) : null);
                      setPage(1);
                    }}
                    className="rf-focus h-9 w-full rounded-md border border-border-subtle bg-surface px-2.5 text-xs text-ink"
                  >
                    {HOTEL_RATE_CEILINGS.map((opt) => (
                      <option
                        key={opt.label}
                        value={opt.paise === null ? "" : String(opt.paise)}
                      >
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {availableAmenities.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                      Included Amenities
                    </p>
                    <div className="space-y-1.5">
                      {availableAmenities.map((amenity) => {
                        const checked = selectedAmenities.includes(amenity);
                        return (
                          <label
                            key={amenity}
                            className="flex items-center gap-2 rounded px-1 py-1 text-xs text-ink hover:bg-muted-surface cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleAmenity(amenity)}
                              className="h-3.5 w-3.5 accent-[var(--brand)] rounded"
                            />
                            <span>{amenity}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <label
                    htmlFor="filter-max-fare"
                    className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Maximum one-way fare
                  </label>
                  <select
                    id="filter-max-fare"
                    value={maxFarePaise === null ? "" : String(maxFarePaise)}
                    onChange={(e) => {
                      setMaxFarePaise(e.target.value ? Number(e.target.value) : null);
                      setPage(1);
                    }}
                    className="rf-focus h-9 w-full rounded-md border border-border-subtle bg-surface px-2.5 text-xs text-ink"
                  >
                    {TRANSPORT_FARE_CEILINGS.map((opt) => (
                      <option
                        key={opt.label}
                        value={opt.paise === null ? "" : String(opt.paise)}
                      >
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="rounded-md border border-border-subtle bg-muted-surface p-3 text-xs text-ink-muted space-y-1">
                  <p className="font-semibold text-ink">Sample fare basis</p>
                  <p className="leading-relaxed">
                    Estimated for {travelers} {travelers === 1 ? "traveler" : "travelers"}{" "}
                    ({roundTrip ? "round-trip" : "one-way"}).
                  </p>
                </div>
              </>
            )}
          </Card>
        </aside>

        {/* Results Column */}
        <div className="lg:col-span-9 space-y-4">
          {/* Toolbar: Count, Compare Trigger & Sort */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface px-4 py-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-ink-muted sm:text-sm">
              <span className="font-semibold text-ink tabular-nums">
                {loading
                  ? "Searching stays and routes..."
                  : `${totalCount} ${
                      activeTab === "STAYS"
                        ? totalCount === 1
                          ? "stay"
                          : "stays"
                        : `${formatTransportModeLabel(activeTab).toLowerCase()} ${
                            totalCount === 1 ? "route" : "routes"
                          }`
                    } found`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {activeTab !== "STAYS" && transportItems.length > 0 ? (
                <Button
                  type="button"
                  variant={showGatewayMap ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => setShowGatewayMap((prev) => !prev)}
                >
                  <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{showGatewayMap ? "Hide gateway map" : "Gateway map"}</span>
                </Button>
              ) : null}

              {currentCompareList.length >= 2 ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setCompareModalType(activeTab === "STAYS" ? "HOTEL" : "TRANSPORT")
                  }
                >
                  <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Compare ({currentCompareList.length})</span>
                </Button>
              ) : currentCompareList.length === 1 ? (
                <span className="text-xs text-ink-muted">
                  Pick 1 more to compare side by side
                </span>
              ) : null}

              <div className="flex items-center gap-2">
                <label htmlFor="discover-sort" className="text-xs text-ink-muted">
                  Sort
                </label>
                {activeTab === "STAYS" ? (
                  <select
                    id="discover-sort"
                    value={hotelSort}
                    onChange={(e) => {
                      setHotelSort(e.target.value as HotelSortOption);
                      setPage(1);
                    }}
                    className="rf-focus h-8 rounded-md border border-border-subtle bg-surface px-2.5 text-xs text-ink"
                  >
                    <option value="price_asc">Rate: Low to High</option>
                    <option value="price_desc">Rate: High to Low</option>
                    <option value="tier">Comfort Tier</option>
                    <option value="name_asc">Name: A to Z</option>
                  </select>
                ) : (
                  <select
                    id="discover-sort"
                    value={transportSort}
                    onChange={(e) => {
                      setTransportSort(e.target.value as TransportSortOption);
                      setPage(1);
                    }}
                    className="rf-focus h-8 rounded-md border border-border-subtle bg-surface px-2.5 text-xs text-ink"
                  >
                    <option value="price_asc">Fare: Low to High</option>
                    <option value="price_desc">Fare: High to Low</option>
                    <option value="duration_asc">Fastest Route</option>
                    <option value="departure_asc">Earliest Departure</option>
                  </select>
                )}
              </div>
            </div>
          </div>

          {/* Optional Collapsible Transport Gateway Map */}
          {!loading &&
          !error &&
          activeTab !== "STAYS" &&
          showGatewayMap &&
          transportItems.length > 0
            ? (() => {
                const mapTarget = selectedTransport ?? transportItems[0]!;
                const pins = buildTransportGatewayPins(mapTarget);
                if (pins.length === 0) return null;
                return (
                  <LazyRoutefolioMap
                    title={`Explore ${mapTarget.destination.name} arrival gateways`}
                    pins={pins}
                    showSequencePolyline
                    roadRoute={gatewayRoadRoute}
                    sequenceDisclaimer="Arrival gateway hubs are mapped separately from the destination center. Onward road routes apply only to mainland road transfers."
                    heightClassName="h-64 sm:h-72"
                  />
                );
              })()
            : null}

          {/* Results Area */}
          {error ? (
            <ErrorState
              title="Could not load discovery results"
              message={error}
              onRetry={() => setRetryNonce((n) => n + 1)}
            />
          ) : loading ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {Array.from({ length: 6 }).map((_, idx) => (
                <DiscoveryCardSkeleton key={idx} />
              ))}
            </div>
          ) : activeTab === "STAYS" ? (
            hotelItems.length === 0 ? (
              <EmptyState
                icon={<BedDouble className="h-5 w-5" />}
                title="No stays match your filters"
                description="Try increasing your maximum price per night, removing an amenity filter, or exploring all 100 Indian destinations."
                action={
                  <Button type="button" variant="outline" onClick={resetAllFilters}>
                    Reset stay filters
                  </Button>
                }
              />
            ) : (
              <>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  {hotelItems.map((hotel) => {
                    const isSelected = selectedHotel?.id === hotel.id;
                    const isCompared = compareHotels.some((h) => h.id === hotel.id);
                    return (
                      <Card
                        key={hotel.id}
                        className={cn(
                          "flex flex-col overflow-hidden transition-colors",
                          isSelected && "ring-2 ring-brand border-brand"
                        )}
                      >
                        <div className="relative aspect-[16/9] w-full overflow-hidden bg-muted-surface">
                          <DestinationPhoto
                            src={hotel.destination.imageUrl}
                            alt={`${hotel.name} in ${hotel.destination.name}`}
                            name={hotel.destination.name}
                            state={hotel.destination.state}
                            sizes="(max-width: 768px) 100vw, 420px"
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                            <Badge
                              variant="sage"
                              className="bg-surface/90 backdrop-blur-xs"
                            >
                              {formatStayTierLabel(hotel.tier)}
                            </Badge>
                          </div>
                          <span className="absolute bottom-2.5 right-2.5 rounded-md bg-ink/75 px-2 py-0.5 text-[10px] font-medium text-surface backdrop-blur-xs">
                            Destination view
                          </span>
                        </div>

                        <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-4">
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h2 className="font-display text-lg font-bold text-ink leading-snug">
                                  {hotel.name}
                                </h2>
                                <p className="text-xs text-ink-muted">
                                  {hotel.locality} ·{" "}
                                  <Link
                                    href={`/destinations/${hotel.destination.slug}`}
                                    className="font-medium text-brand hover:underline"
                                  >
                                    {hotel.destination.name}, {hotel.destination.state}
                                  </Link>
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {hotel.amenities.slice(0, 4).map((amenity) => (
                                <span
                                  key={amenity}
                                  className="rounded-md border border-border-subtle bg-muted-surface px-2 py-0.5 text-[11px] text-ink-muted"
                                >
                                  {amenity}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-3 border-t border-border-subtle pt-3">
                            <div className="flex items-baseline justify-between gap-2">
                              <div>
                                <span className="font-display text-lg font-bold text-ink tabular-nums">
                                  {formatInrFromPaise(hotel.pricePerNightPaise)}
                                </span>
                                <span className="text-xs text-ink-muted"> / night</span>
                              </div>
                              <span className="text-xs font-medium text-ink-muted tabular-nums">
                                Est. {formatInrFromPaise(hotel.quote.staySubtotalPaise)} (
                                {hotel.quote.nights}{" "}
                                {hotel.quote.nights === 1 ? "night" : "nights"} ·{" "}
                                {hotel.quote.rooms}{" "}
                                {hotel.quote.rooms === 1 ? "room" : "rooms"})
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                variant={isSelected ? "secondary" : "primary"}
                                size="sm"
                                className="flex-1"
                                onClick={() =>
                                  setSelectedHotel((prev) =>
                                    prev?.id === hotel.id ? null : hotel
                                  )
                                }
                              >
                                {isSelected ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Selected Stay</span>
                                  </>
                                ) : (
                                  <span>Select for Trip</span>
                                )}
                              </Button>

                              <Button
                                type="button"
                                variant={isCompared ? "secondary" : "outline"}
                                size="sm"
                                onClick={() => toggleCompareHotel(hotel)}
                                aria-pressed={isCompared}
                              >
                                {isCompared ? "Comparing" : "Compare"}
                              </Button>

                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  setDetailTarget({ kind: "HOTEL", id: hotel.id })
                                }
                              >
                                Details
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>

                {realHotelReferences.length > 0 ? (
                  <div className="pt-2">
                    <OsmHotelReferencesList
                      destinationName={
                        hotelItems[0]?.destination.name ??
                        destinationOptions.find((d) => d.slug === destinationSlug)
                          ?.name ??
                        "Selected Destination"
                      }
                      references={realHotelReferences}
                    />
                  </div>
                ) : null}
              </>
            )
          ) : transportItems.length === 0 ? (
            <EmptyState
              icon={modeIcon(activeTab, "h-5 w-5")}
              title={`No ${formatTransportModeLabel(activeTab).toLowerCase()} routes match your filters`}
              description="Direct routes may vary by origin hub or fare ceiling. Try selecting Any departure city or another travel mode."
              action={
                <Button type="button" variant="outline" onClick={resetAllFilters}>
                  Reset route filters
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {transportItems.map((tr) => {
                const isSelected = selectedTransport?.id === tr.id;
                const isCompared = compareTransports.some((item) => item.id === tr.id);
                return (
                  <Card
                    key={tr.id}
                    className={cn(
                      "flex flex-col justify-between transition-colors",
                      isSelected && "ring-2 ring-brand border-brand"
                    )}
                  >
                    <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-5">
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="sage" icon={modeIcon(tr.mode, "h-3 w-3")}>
                                {formatTransportModeLabel(tr.mode)}
                              </Badge>
                            </div>
                            <h2 className="font-display text-lg font-bold text-ink leading-snug pt-0.5">
                              {tr.carrierName}
                            </h2>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-display text-lg font-bold text-ink tabular-nums">
                              {formatInrFromPaise(tr.pricePerPersonPaise)}
                            </div>
                            <div className="text-[11px] text-ink-muted">
                              per person · one-way
                            </div>
                          </div>
                        </div>

                        <div className="rounded-lg border border-border-subtle bg-muted-surface px-3.5 py-3 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 space-y-0.5">
                              {tr.originCode && tr.mode !== "BUS" ? (
                                <div className="font-display text-sm font-bold tracking-tight text-ink tabular-nums">
                                  {tr.originCode}
                                </div>
                              ) : null}
                              <div className="font-semibold text-ink break-words">
                                {tr.originCity}
                              </div>
                              {tr.originTerminal ? (
                                <div
                                  title={tr.originTerminal}
                                  className="text-[11px] leading-snug text-ink-muted break-words"
                                >
                                  {tr.originTerminal}
                                </div>
                              ) : null}
                              <div className="text-[11px] text-ink-muted tabular-nums">
                                Departs {tr.departureTime}
                              </div>
                            </div>

                            <div className="flex flex-col items-center shrink-0 pt-1 text-ink-muted">
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium tabular-nums">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                {formatTransportDuration(tr.durationMins)}
                              </span>
                              {roundTrip ? (
                                <ArrowLeftRight
                                  className="h-3.5 w-3.5 text-brand mt-1"
                                  aria-label="Round-trip corridor"
                                />
                              ) : (
                                <ArrowRight
                                  className="h-3.5 w-3.5 text-brand mt-1"
                                  aria-label="One-way corridor"
                                />
                              )}
                            </div>

                            <div className="min-w-0 flex-1 text-right space-y-0.5">
                              {tr.arrivalCode && tr.mode !== "BUS" ? (
                                <div className="font-display text-sm font-bold tracking-tight text-brand tabular-nums">
                                  {tr.arrivalCode}
                                </div>
                              ) : null}
                              <div className="font-semibold text-ink break-words">
                                {tr.arrivalCity ?? tr.destination.name}
                              </div>
                              {tr.arrivalTerminal ? (
                                <div
                                  title={tr.arrivalTerminal}
                                  className="text-[11px] leading-snug text-ink-muted break-words"
                                >
                                  {tr.arrivalTerminal}
                                </div>
                              ) : null}
                              <Link
                                href={`/destinations/${tr.destination.slug}`}
                                className="inline-block text-[11px] font-medium text-brand hover:underline break-words"
                              >
                                For {tr.destination.name}
                              </Link>
                            </div>
                          </div>

                          {tr.onwardTransferNote ? (
                            <p className="border-t border-border-subtle pt-2 text-[11px] leading-relaxed text-ink-muted">
                              {tr.onwardTransferNote}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="space-y-3 border-t border-border-subtle pt-3">
                        <div className="flex items-center justify-between text-xs text-ink-muted tabular-nums">
                          <span>
                            {tr.quote.roundTrip
                              ? "Round-trip estimate"
                              : "One-way estimate"}{" "}
                            · {tr.quote.travelers} traveler
                            {tr.quote.travelers === 1 ? "" : "s"}
                          </span>
                          <span className="font-semibold text-ink">
                            Est. {formatInrFromPaise(tr.quote.transportSubtotalPaise)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant={isSelected ? "secondary" : "primary"}
                            size="sm"
                            className="flex-1"
                            onClick={() =>
                              setSelectedTransport((prev) =>
                                prev?.id === tr.id ? null : tr
                              )
                            }
                          >
                            {isSelected ? (
                              <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Selected Route</span>
                              </>
                            ) : (
                              <span>Select for Trip</span>
                            )}
                          </Button>

                          <Button
                            type="button"
                            variant={isCompared ? "secondary" : "outline"}
                            size="sm"
                            onClick={() => toggleCompareTransport(tr)}
                            aria-pressed={isCompared}
                          >
                            {isCompared ? "Comparing" : "Compare"}
                          </Button>

                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setDetailTarget({ kind: "TRANSPORT", id: tr.id })
                            }
                          >
                            Details
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {!loading && !error && totalPages > 1 ? (
            <nav
              aria-label="Discovery pagination"
              className="flex flex-wrap items-center justify-center gap-1.5 pt-2"
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  resultsTopRef.current?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                Previous
              </Button>
              {buildPageList(page, totalPages).map((item, idx) =>
                item === "ellipsis" ? (
                  <span key={`e-${idx}`} className="px-2 text-xs text-ink-muted">
                    …
                  </span>
                ) : (
                  <Button
                    key={item}
                    type="button"
                    variant={item === page ? "primary" : "ghost"}
                    size="sm"
                    onClick={() => {
                      setPage(item);
                      resultsTopRef.current?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="tabular-nums"
                  >
                    {item}
                  </Button>
                )
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => {
                  setPage((p) => Math.min(totalPages, p + 1));
                  resultsTopRef.current?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                Next
              </Button>
            </nav>
          ) : null}
        </div>
      </div>

      {/* Sticky Selection & Quote Bar */}
      {selectedHotel || selectedTransport ? (
        <aside
          aria-label="Selected options for your Trip Plan"
          className="sticky bottom-3 z-30 rounded-xl border border-brand/40 bg-surface p-3 shadow-xl sm:bottom-4 sm:p-4"
        >
          <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="sage" icon={<Sparkles className="h-3 w-3" />}>
                  Selected for your Trip Plan
                </Badge>
                <span className="text-xs text-ink-muted tabular-nums">
                  {computedNights} {computedNights === 1 ? "night" : "nights"} ·{" "}
                  {travelers} traveler{travelers === 1 ? "" : "s"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink">
                {selectedHotel ? (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <Building2
                      className="h-3.5 w-3.5 shrink-0 text-brand"
                      aria-hidden="true"
                    />
                    <strong className="break-words">{selectedHotel.name}</strong>
                    <span className="text-ink-muted">
                      ({formatStayTierLabel(selectedHotel.tier)})
                    </span>
                    <button
                      type="button"
                      aria-label="Remove selected stay"
                      onClick={() => setSelectedHotel(null)}
                      className="text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ) : null}

                {selectedTransport ? (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    {modeIcon(selectedTransport.mode, "h-3.5 w-3.5 shrink-0 text-brand")}
                    <strong className="break-words">
                      {selectedTransport.carrierName}
                    </strong>
                    <span className="text-ink-muted">
                      from {selectedTransport.originCity}
                    </span>
                    <button
                      type="button"
                      aria-label="Remove selected route"
                      onClick={() => setSelectedTransport(null)}
                      className="text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ) : null}
              </div>

              {quoteError ? <p className="text-xs text-danger">{quoteError}</p> : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 md:justify-end">
              <div className="text-left md:text-right">
                <div className="text-[10px] uppercase tracking-wide text-ink-muted">
                  Estimated Total
                </div>
                <div className="font-display text-lg font-bold text-ink tabular-nums sm:text-xl">
                  {quoteBusy
                    ? "Calculating..."
                    : activeQuote
                      ? formatInrFromPaise(activeQuote.estStayTravelPaise)
                      : "—"}
                </div>
                {activeQuote && !quoteBusy ? (
                  <div className="hidden text-[11px] text-ink-muted tabular-nums sm:block">
                    Approx. {formatInrFromPaise(activeQuote.perPersonPaise)} / person
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSelectedHotel(null);
                    setSelectedTransport(null);
                  }}
                >
                  Clear
                </Button>
                {initialTripId ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    isLoading={savingToTripBusy}
                    loadingText="Saving..."
                    onClick={() => void handleApplyToSavedTrip()}
                  >
                    Apply to Saved Trip →
                  </Button>
                ) : (
                  <Link
                    href={targetPlannerHref}
                    className={buttonClasses({ variant: "primary", size: "sm" })}
                  >
                    <span className="sm:hidden">Build Trip Plan →</span>
                    <span className="hidden sm:inline">
                      Build Trip Plan with Selection →
                    </span>
                  </Link>
                )}
                <Link
                  href={targetBookingHref}
                  className={buttonClasses({ variant: "outline", size: "sm" })}
                >
                  <span className="sm:hidden">Book Hold</span>
                  <span className="hidden sm:inline">Proceed to Simulated Booking</span>
                </Link>
              </div>
            </div>
          </div>
        </aside>
      ) : null}

      {/* Detail Modal (Hotel or Transport) */}
      <Dialog
        open={detailTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDetailTarget(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {detailLoading ? (
            <div className="space-y-4 py-4">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : detailError ? (
            <ErrorState
              title="Details unavailable"
              message={detailError}
              onRetry={() => setDetailTarget((prev) => (prev ? { ...prev } : null))}
            />
          ) : hotelDetail ? (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-1.5 pb-1">
                  <Badge variant="neutral">Preview Stay</Badge>
                  <Badge variant="sage">{formatStayTierLabel(hotelDetail.tier)}</Badge>
                </div>
                <DialogTitle>{hotelDetail.name}</DialogTitle>
                <DialogDescription>
                  {hotelDetail.locality} · {hotelDetail.destination.name},{" "}
                  {hotelDetail.destination.state}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 pt-2">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-border-subtle bg-muted-surface p-3.5 space-y-1">
                    <div className="text-xs text-ink-muted">Sample nightly rate</div>
                    <div className="font-display text-xl font-bold text-ink tabular-nums">
                      {formatInrFromPaise(hotelDetail.pricePerNightPaise)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border-subtle bg-muted-surface p-3.5 space-y-1">
                    <div className="text-xs text-ink-muted">
                      Group estimate ({hotelDetail.quote.nights} nights ·{" "}
                      {hotelDetail.quote.rooms} room
                      {hotelDetail.quote.rooms === 1 ? "" : "s"})
                    </div>
                    <div className="font-display text-xl font-bold text-ink tabular-nums">
                      {formatInrFromPaise(hotelDetail.quote.staySubtotalPaise)}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    Amenities listed
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {hotelDetail.amenities.map((am) => (
                      <Badge key={am} variant="neutral">
                        {am}
                      </Badge>
                    ))}
                  </div>
                </div>

                {hotelDetail.alternatives.length > 0 ? (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                      Other tiers in {hotelDetail.destination.name}
                    </h3>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {hotelDetail.alternatives.map((alt) => (
                        <button
                          key={alt.id}
                          type="button"
                          onClick={() => setDetailTarget({ kind: "HOTEL", id: alt.id })}
                          className="rf-focus rounded-lg border border-border-subtle bg-surface p-3 text-left hover:border-brand cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-ink">{alt.name}</div>
                          <div className="text-[11px] text-ink-muted tabular-nums">
                            {formatStayTierLabel(alt.tier)} ·{" "}
                            {formatInrFromPaise(alt.pricePerNightPaise)}/night
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="rounded-md border border-border-subtle bg-muted-surface px-3 py-2 text-[11px] text-ink-muted">
                  <strong>Scope note:</strong> Sample preview inventory only; excludes{" "}
                  {hotelDetail.exclusions.map((e) => e.toLowerCase()).join(", ")}.
                </div>

                <div className="flex flex-wrap justify-end gap-2 border-t border-border-subtle pt-3">
                  <Link
                    href={`/destinations/${hotelDetail.destination.slug}`}
                    className={buttonClasses({ variant: "outline", size: "sm" })}
                  >
                    Destination guide
                  </Link>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setSelectedHotel(hotelDetail);
                      setDetailTarget(null);
                    }}
                  >
                    Select stay for Trip Plan
                  </Button>
                </div>
              </div>
            </>
          ) : transportDetail ? (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-1.5 pb-1">
                  <Badge variant="neutral">Preview Corridor</Badge>
                  <Badge variant="sage" icon={modeIcon(transportDetail.mode, "h-3 w-3")}>
                    {formatTransportModeLabel(transportDetail.mode)}
                  </Badge>
                </div>
                <DialogTitle>{transportDetail.carrierName}</DialogTitle>
                <DialogDescription>
                  {transportDetail.originCode &&
                  transportDetail.arrivalCode &&
                  transportDetail.mode !== "BUS"
                    ? `${transportDetail.originCity} (${transportDetail.originCode}) → ${
                        transportDetail.arrivalCity ?? transportDetail.destination.name
                      } (${transportDetail.arrivalCode})`
                    : `${transportDetail.originCity} → ${
                        transportDetail.arrivalCity ?? transportDetail.destination.name
                      }`}{" "}
                  · For {transportDetail.destination.name},{" "}
                  {transportDetail.destination.state}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 pt-2">
                {transportDetail.originTerminal || transportDetail.arrivalTerminal ? (
                  <div className="rounded-lg border border-border-subtle bg-muted-surface px-3.5 py-2.5 text-xs space-y-1">
                    <div className="font-medium text-ink">
                      {transportDetail.originTerminal ?? transportDetail.originCity} →{" "}
                      {transportDetail.arrivalTerminal ??
                        transportDetail.arrivalCity ??
                        transportDetail.destination.name}
                    </div>
                    {transportDetail.onwardTransferNote ? (
                      <p className="text-[11px] text-ink-muted">
                        {transportDetail.onwardTransferNote}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-border-subtle bg-muted-surface p-3 space-y-1">
                    <div className="text-xs text-ink-muted">Departure</div>
                    <div className="font-display text-lg font-bold text-ink tabular-nums">
                      {transportDetail.departureTime}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border-subtle bg-muted-surface p-3 space-y-1">
                    <div className="text-xs text-ink-muted">Duration</div>
                    <div className="font-display text-lg font-bold text-ink tabular-nums">
                      {formatTransportDuration(transportDetail.durationMins)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border-subtle bg-muted-surface p-3 space-y-1">
                    <div className="text-xs text-ink-muted">
                      {transportDetail.quote.roundTrip ? "Round-trip" : "One-way"} ·{" "}
                      {transportDetail.quote.travelers}{" "}
                      {transportDetail.quote.travelers === 1 ? "traveler" : "travelers"}
                    </div>
                    <div className="font-display text-lg font-bold text-ink tabular-nums">
                      {formatInrFromPaise(transportDetail.quote.transportSubtotalPaise)}
                    </div>
                  </div>
                </div>

                {transportDetail.alternatives.length > 0 ? (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                      Alternative corridors to {transportDetail.destination.name}
                    </h3>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {transportDetail.alternatives.map((alt) => (
                        <button
                          key={alt.id}
                          type="button"
                          onClick={() =>
                            setDetailTarget({ kind: "TRANSPORT", id: alt.id })
                          }
                          className="rf-focus rounded-lg border border-border-subtle bg-surface p-3 text-left hover:border-brand cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-ink">
                            {alt.carrierName}
                          </div>
                          <div className="text-[11px] text-ink-muted tabular-nums">
                            {formatTransportModeLabel(alt.mode)} ·{" "}
                            {alt.originCode && alt.arrivalCode && alt.mode !== "BUS"
                              ? `${alt.originCode} → ${alt.arrivalCode}`
                              : `from ${alt.originCity}`}{" "}
                            · {formatInrFromPaise(alt.pricePerPersonPaise)} / person
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {(() => {
                  const detailPins = buildTransportGatewayPins(transportDetail);
                  if (detailPins.length === 0) return null;
                  return (
                    <LazyRoutefolioMap
                      title={`Explore ${transportDetail.destination.name} gateways`}
                      pins={detailPins}
                      showSequencePolyline
                      roadRoute={gatewayRoadRoute}
                      sequenceDisclaimer="Arrival gateway hubs are shown separately from the destination center."
                      heightClassName="h-56"
                    />
                  );
                })()}

                <div className="rounded-md border border-border-subtle bg-muted-surface px-3 py-2 text-[11px] text-ink-muted">
                  <strong>Scope note:</strong> Sample corridor preview only; excludes{" "}
                  {transportDetail.exclusions.map((e) => e.toLowerCase()).join(", ")}.
                </div>

                <div className="flex flex-wrap justify-end gap-2 border-t border-border-subtle pt-3">
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setSelectedTransport(transportDetail);
                      setDetailTarget(null);
                    }}
                  >
                    Select route for Trip Plan
                  </Button>
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Side-by-Side Comparison Modal */}
      <Dialog
        open={compareModalType !== null}
        onOpenChange={(open) => {
          if (!open) setCompareModalType(null);
        }}
      >
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Compare{" "}
              {compareModalType === "HOTEL"
                ? `Stays (${compareHotels.length})`
                : `Routes (${compareTransports.length})`}
            </DialogTitle>
            <DialogDescription>
              Side-by-side comparison using sample estimates for {computedNights} nights
              and {travelers} traveler{travelers === 1 ? "" : "s"}.
            </DialogDescription>
          </DialogHeader>

          {compareModalType === "HOTEL" ? (
            <div className="overflow-x-auto pt-2">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border-subtle">
                    <th className="py-2 pr-4 font-semibold text-ink-muted">Attribute</th>
                    {compareHotels.map((h) => (
                      <th key={h.id} className="py-2 px-3 font-bold text-ink">
                        {h.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-ink-muted">
                      Destination
                    </td>
                    {compareHotels.map((h) => (
                      <td key={h.id} className="py-2.5 px-3 text-ink">
                        {h.destination.name}, {h.destination.state}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-ink-muted">
                      Comfort tier
                    </td>
                    {compareHotels.map((h) => (
                      <td key={h.id} className="py-2.5 px-3">
                        <Badge variant="sage">{formatStayTierLabel(h.tier)}</Badge>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-ink-muted">
                      Nightly rate
                    </td>
                    {compareHotels.map((h) => (
                      <td
                        key={h.id}
                        className="py-2.5 px-3 font-semibold text-ink tabular-nums"
                      >
                        {formatInrFromPaise(h.pricePerNightPaise)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-ink-muted">
                      Est. group stay total
                    </td>
                    {compareHotels.map((h) => (
                      <td
                        key={h.id}
                        className="py-2.5 px-3 font-bold text-ink tabular-nums"
                      >
                        {formatInrFromPaise(h.quote.staySubtotalPaise)} ({h.quote.rooms}{" "}
                        {h.quote.rooms === 1 ? "room" : "rooms"})
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-ink-muted">Amenities</td>
                    {compareHotels.map((h) => (
                      <td key={h.id} className="py-2.5 px-3 text-ink-muted">
                        {h.amenities.join(", ")}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4" />
                    {compareHotels.map((h) => (
                      <td key={h.id} className="py-3 px-3">
                        <Button
                          type="button"
                          size="sm"
                          variant={selectedHotel?.id === h.id ? "secondary" : "primary"}
                          onClick={() => {
                            setSelectedHotel(h);
                            setCompareModalType(null);
                          }}
                        >
                          {selectedHotel?.id === h.id ? "Selected" : "Select stay"}
                        </Button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto pt-2">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border-subtle">
                    <th className="py-2 pr-4 font-semibold text-ink-muted">Attribute</th>
                    {compareTransports.map((t) => (
                      <th key={t.id} className="py-2 px-3 font-bold text-ink">
                        {t.carrierName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-ink-muted">Corridor</td>
                    {compareTransports.map((t) => (
                      <td key={t.id} className="py-2.5 px-3 text-ink">
                        <div>
                          {t.originCode && t.arrivalCode && t.mode !== "BUS"
                            ? `${t.originCity} (${t.originCode}) → ${
                                t.arrivalCity ?? t.destination.name
                              } (${t.arrivalCode})`
                            : `${t.originCity} → ${t.arrivalCity ?? t.destination.name}`}
                        </div>
                        {t.onwardTransferNote ? (
                          <div className="text-[11px] text-ink-muted">
                            {t.onwardTransferNote}
                          </div>
                        ) : null}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-ink-muted">Mode</td>
                    {compareTransports.map((t) => (
                      <td key={t.id} className="py-2.5 px-3">
                        <Badge variant="sage">{formatTransportModeLabel(t.mode)}</Badge>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-ink-muted">
                      Departure &amp; duration
                    </td>
                    {compareTransports.map((t) => (
                      <td key={t.id} className="py-2.5 px-3 text-ink tabular-nums">
                        {t.departureTime} · {formatTransportDuration(t.durationMins)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-ink-muted">
                      Est. total ({roundTrip ? "Round-trip" : "One-way"})
                    </td>
                    {compareTransports.map((t) => (
                      <td
                        key={t.id}
                        className="py-2.5 px-3 font-bold text-ink tabular-nums"
                      >
                        {formatInrFromPaise(t.quote.transportSubtotalPaise)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 pr-4" />
                    {compareTransports.map((t) => (
                      <td key={t.id} className="py-3 px-3">
                        <Button
                          type="button"
                          size="sm"
                          variant={
                            selectedTransport?.id === t.id ? "secondary" : "primary"
                          }
                          onClick={() => {
                            setSelectedTransport(t);
                            setCompareModalType(null);
                          }}
                        >
                          {selectedTransport?.id === t.id ? "Selected" : "Select route"}
                        </Button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
