"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { Compass, ExternalLink, MapPin, Maximize2 } from "lucide-react";
import * as maplibregl from "maplibre-gl";
import React from "react";
import { Badge, Button, buttonClasses } from "@/components/ui";
import type { RoadRouteGeometry } from "@/lib/discovery-api";
import {
  buildGoogleMapsPlaceUrl,
  isValidIndiaCoord,
  OPENFREEMAP_STYLES,
} from "@/lib/maps";
import { cn } from "@/lib/utils";

export type MapPinKind =
  | "destination"
  | "attraction"
  | "gateway"
  | "origin"
  | "sequence";

export interface MapPinItem {
  id: string;
  lat: number;
  lng: number;
  label: string;
  sublabel?: string;
  badge?: string;
  kind?: MapPinKind;
  sequenceNumber?: number;
  googleMapsUrl?: string;
}

export interface RoutefolioMapProps {
  title: string;
  pins: MapPinItem[];
  selectedPinId?: string | null;
  onSelectPin?: (pinId: string) => void;
  /** Draws dashed straight connecting line clearly marked illustrative — never claims real routing */
  showSequencePolyline?: boolean;
  /** Verified road route geometry from cached OSRM lookup (solid line, never claims live traffic) */
  roadRoute?: RoadRouteGeometry | null;
  sequenceDisclaimer?: string;
  heightClassName?: string;
  className?: string;
  headerAction?: React.ReactNode;
}

function canCreateWebGLContext(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2") ||
        canvas.getContext("webgl") ||
        canvas.getContext("experimental-webgl")
    );
  } catch {
    return false;
  }
}

function readIsDarkTheme(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("dark");
}

function buildMarkerElement(
  pin: MapPinItem,
  isSelected: boolean,
  onClick: () => void
): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute(
    "aria-label",
    pin.sequenceNumber
      ? `Stop ${pin.sequenceNumber}: ${pin.label}`
      : `${pin.badge ? `${pin.badge} ` : ""}${pin.label}`
  );
  btn.setAttribute("aria-pressed", isSelected ? "true" : "false");

  const baseBg =
    pin.kind === "gateway"
      ? "bg-[#9A5B13] text-white border-white"
      : pin.kind === "origin"
        ? "bg-[#3F4A45] text-white border-white"
        : isSelected
          ? "bg-[#1B4332] text-white border-[#D9EFE4] ring-2 ring-[#1B4332]/40 scale-110"
          : "bg-[#1B4332]/90 text-white border-white hover:bg-[#1B4332]";

  btn.className = cn(
    "rf-focus flex h-7 min-w-7 items-center justify-center rounded-full border-2 px-1.5 text-[11px] font-bold shadow-md transition-transform cursor-pointer select-none",
    baseBg
  );

  const labelText = pin.sequenceNumber
    ? String(pin.sequenceNumber)
    : pin.badge && pin.badge !== "Spot" && pin.badge.length <= 5
      ? pin.badge
      : "";

  if (labelText) {
    btn.textContent = labelText;
  } else {
    btn.innerHTML =
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';
  }

  btn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    onClick();
  });
  return btn;
}

const SEQUENCE_SOURCE_ID = "rf-sequence-source";
const SEQUENCE_LAYER_ID = "rf-sequence-line";

function applySequenceOverlay(
  map: maplibregl.Map,
  validPins: MapPinItem[],
  show: boolean,
  dark: boolean,
  roadRoute?: RoadRouteGeometry | null
) {
  if (!map.isStyleLoaded()) return;
  if (map.getLayer(SEQUENCE_LAYER_ID)) map.removeLayer(SEQUENCE_LAYER_ID);
  if (map.getSource(SEQUENCE_SOURCE_ID)) map.removeSource(SEQUENCE_SOURCE_ID);

  const hasVerifiedRoad =
    roadRoute?.status === "ok" &&
    roadRoute.routeType === "osrm_road" &&
    roadRoute.coordinates.length >= 2;

  if (!hasVerifiedRoad && (!show || validPins.length < 2)) return;

  const lineCoords = hasVerifiedRoad
    ? roadRoute!.coordinates
    : validPins.map((p) => [p.lng, p.lat]);

  map.addSource(SEQUENCE_SOURCE_ID, {
    type: "geojson",
    data: {
      type: "Feature",
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: lineCoords,
      },
    },
  });

  map.addLayer({
    id: SEQUENCE_LAYER_ID,
    type: "line",
    source: SEQUENCE_SOURCE_ID,
    layout: {
      "line-join": "round",
      "line-cap": "round",
    },
    paint: hasVerifiedRoad
      ? {
          "line-color": dark ? "#52B788" : "#1B4332",
          "line-width": 3.25,
          "line-opacity": 0.88,
        }
      : {
          "line-color": dark ? "#52B788" : "#1B4332",
          "line-width": 2.25,
          "line-dasharray": [2.2, 2.2],
          "line-opacity": 0.78,
        },
  });
}

function fitMapToPins(map: maplibregl.Map, pins: MapPinItem[]) {
  if (pins.length === 0) return;
  if (pins.length === 1) {
    map.easeTo({
      center: [pins[0]!.lng, pins[0]!.lat],
      zoom: 12.2,
      duration: 400,
    });
    return;
  }
  const bounds = new maplibregl.LngLatBounds();
  for (const p of pins) {
    bounds.extend([p.lng, p.lat]);
  }
  map.fitBounds(bounds, { padding: 48, maxZoom: 13.5, duration: 450 });
}

export default function RoutefolioMap({
  title,
  pins,
  selectedPinId,
  onSelectPin,
  showSequencePolyline = false,
  roadRoute = null,
  sequenceDisclaimer,
  heightClassName = "h-72 sm:h-80",
  className,
  headerAction,
}: RoutefolioMapProps) {
  const validPins = React.useMemo(
    () => pins.filter((p) => isValidIndiaCoord(p.lat, p.lng)),
    [pins]
  );

  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const regionRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<maplibregl.Map | null>(null);
  const markersRef = React.useRef<maplibregl.Marker[]>([]);

  const [inView, setInView] = React.useState(
    () => typeof IntersectionObserver === "undefined"
  );
  const [darkTheme, setDarkTheme] = React.useState<boolean>(() => readIsDarkTheme());
  const [mapUnavailable, setMapUnavailable] = React.useState<boolean>(
    () => typeof window !== "undefined" && !canCreateWebGLContext()
  );
  const [internalSelectedId, setInternalSelectedId] = React.useState<string | null>(
    validPins[0]?.id ?? null
  );

  const activePinId =
    selectedPinId !== undefined ? selectedPinId : internalSelectedId;
  const activePin =
    validPins.find((p) => p.id === activePinId) ?? validPins[0] ?? null;

  const handleSelect = React.useCallback(
    (pinId: string) => {
      setInternalSelectedId(pinId);
      onSelectPin?.(pinId);
    },
    [onSelectPin]
  );

  // Lazy visibility trigger via IntersectionObserver (re-attaches if component returned null before pins loaded)
  React.useEffect(() => {
    if (inView || typeof IntersectionObserver === "undefined") return;
    const el = regionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [inView, validPins.length]);

  // Track theme changes cleanly
  React.useEffect(() => {
    const syncTheme = () => setDarkTheme(readIsDarkTheme());
    window.addEventListener("rf-theme-change", syncTheme);
    const mo = new MutationObserver(syncTheme);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => {
      window.removeEventListener("rf-theme-change", syncTheme);
      mo.disconnect();
    };
  }, []);

  // Instantiate MapLibre GL map once visible & WebGL supported
  React.useEffect(() => {
    if (!inView || mapUnavailable || validPins.length === 0) return;
    const container = containerRef.current;
    if (!container) return;

    if (!canCreateWebGLContext()) {
      return;
    }

    maplibregl.setWorkerUrl("/vendor/maplibre/maplibre-gl-worker.mjs");

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container,
        style: darkTheme ? OPENFREEMAP_STYLES.dark : OPENFREEMAP_STYLES.light,
        center: [validPins[0]!.lng, validPins[0]!.lat],
        zoom: 11,
        attributionControl: false,
      });
    } catch {
      queueMicrotask(() => setMapUnavailable(true));
      return;
    }

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      "top-right"
    );

    map.on("error", () => {
      // Only fall back if initial map failed cleanly without throwing uncaught rejections
      if (!map.isStyleLoaded()) {
        setMapUnavailable(true);
      }
    });

    map.on("load", () => {
      applySequenceOverlay(map, validPins, showSequencePolyline, darkTheme, roadRoute);
      fitMapToPins(map, validPins);
    });

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            map.resize();
          })
        : null;
    resizeObserver?.observe(container);

    mapRef.current = map;

    for (const pin of validPins) {
      const el = buildMarkerElement(pin, pin.id === activePin?.id, () =>
        handleSelect(pin.id)
      );
      const marker = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([pin.lng, pin.lat])
        .addTo(map);
      markersRef.current.push(marker);
    }

    return () => {
      resizeObserver?.disconnect();
      for (const m of markersRef.current) m.remove();
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // Initialize map instance once when mounted into view
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, mapUnavailable]);

  // Sync style when light/dark theme flips
  React.useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setStyle(darkTheme ? OPENFREEMAP_STYLES.dark : OPENFREEMAP_STYLES.light);
    map.once("style.load", () => {
      applySequenceOverlay(map, validPins, showSequencePolyline, darkTheme, roadRoute);
    });
  }, [darkTheme, showSequencePolyline, validPins, roadRoute]);

  // Sync markers, polyline & fit-to-bounds whenever pins or selection updates
  React.useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const m of markersRef.current) m.remove();
    markersRef.current = [];

    for (const pin of validPins) {
      const el = buildMarkerElement(pin, pin.id === activePin?.id, () =>
        handleSelect(pin.id)
      );
      const marker = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([pin.lng, pin.lat])
        .addTo(map);
      markersRef.current.push(marker);
    }

    if (map.isStyleLoaded()) {
      applySequenceOverlay(map, validPins, showSequencePolyline, darkTheme, roadRoute);
    }
  }, [validPins, activePin?.id, handleSelect, showSequencePolyline, darkTheme, roadRoute]);

  // Smooth pan when parent highlights a pin from stop cards
  React.useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPinId) return;
    const match = validPins.find((p) => p.id === selectedPinId);
    if (!match) return;
    map.easeTo({ center: [match.lng, match.lat], duration: 400 });
  }, [selectedPinId, validPins]);

  if (validPins.length === 0) {
    return null;
  }

  return (
    <div
      ref={regionRef}
      role="region"
      aria-label={title}
      className={cn(
        "overflow-hidden rounded-xl border border-border-subtle bg-surface",
        className
      )}
    >
      {/* Map Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Compass className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
          <h3 className="font-display text-sm font-bold text-ink">{title}</h3>
          {roadRoute?.status === "ok" && roadRoute.distanceKm !== null ? (
            <Badge variant="sage" className="tabular-nums">
              Road route · ~{roadRoute.distanceKm} km · {roadRoute.durationMins} min
            </Badge>
          ) : showSequencePolyline ? (
            <Badge variant="neutral">Illustrative pin order</Badge>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!mapUnavailable && inView ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Show all mapped places"
              onClick={() => {
                if (mapRef.current) fitMapToPins(mapRef.current, validPins);
              }}
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Show all places</span>
            </Button>
          ) : null}
          {headerAction}
        </div>
      </div>

      {/* Interactive Canvas or Accessible Fallback */}
      {mapUnavailable ? (
        <div className="bg-muted-surface px-4 py-5 space-y-3">
          <p className="text-xs text-ink-muted">
            Interactive vector canvas is unavailable on this browser session. Use the
            verified coordinates and external Google Maps links below.
          </p>
        </div>
      ) : (
        <div
          ref={containerRef}
          className={cn("relative w-full bg-muted-surface", heightClassName)}
        />
      )}

      {/* Accessible Pin Selector Strip + Active Pin Card */}
      <div className="space-y-3 border-t border-border-subtle bg-surface px-4 py-3">
        <div className="flex flex-wrap gap-1.5" role="list" aria-label="Mapped locations">
          {validPins.map((pin) => {
            const isSelected = activePin?.id === pin.id;
            return (
              <button
                key={pin.id}
                type="button"
                role="listitem"
                onClick={() => {
                  handleSelect(pin.id);
                  if (mapRef.current) {
                    mapRef.current.easeTo({
                      center: [pin.lng, pin.lat],
                      zoom: Math.max(mapRef.current.getZoom(), 11.5),
                      duration: 420,
                    });
                  }
                }}
                className="rf-focus inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer"
                style={
                  isSelected
                    ? {
                        backgroundColor: "var(--primary)",
                        borderColor: "var(--primary)",
                        color: "var(--primary-fg)",
                      }
                    : {
                        backgroundColor: "var(--bg-muted)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }
                }
              >
                {pin.sequenceNumber ? (
                  <span className="font-bold tabular-nums">{pin.sequenceNumber}.</span>
                ) : pin.badge ? (
                  <span className="font-bold">{pin.badge}</span>
                ) : (
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                )}
                <span className="truncate max-w-44">{pin.label}</span>
              </button>
            );
          })}
        </div>

        {activePin ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-muted-surface px-3 py-2 text-xs">
            <div className="min-w-0 space-y-0.5">
              <div className="font-semibold text-ink">
                {activePin.sequenceNumber
                  ? `${activePin.sequenceNumber}. ${activePin.label}`
                  : activePin.label}
              </div>
              {activePin.sublabel ? (
                <p className="text-[11px] text-ink-muted">{activePin.sublabel}</p>
              ) : null}
            </div>

            <a
              href={
                activePin.googleMapsUrl ??
                buildGoogleMapsPlaceUrl({
                  lat: activePin.lat,
                  lng: activePin.lng,
                  query: activePin.label,
                })
              }
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses({ variant: "outline", size: "sm" })}
            >
              <span>Google Maps</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-ink-subtle">
          <span>
            {roadRoute?.status === "ok"
              ? roadRoute.note
              : roadRoute?.status === "fallback"
                ? roadRoute.note
                : sequenceDisclaimer ||
                  (showSequencePolyline
                    ? "Illustrative visit order only — line connects pins directly, not actual road routes or drive times."
                    : "Map pins reflect curated Indian locations.")}
          </span>
          <span>
            <a
              href="https://openfreemap.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              OpenFreeMap
            </a>{" "}
            · ©{" "}
            <a
              href="https://www.openmaptiles.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              OpenMapTiles
            </a>{" "}
            · ©{" "}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              OpenStreetMap contributors (ODbL)
            </a>
            {roadRoute?.status === "ok" ? " · Routing via OSRM" : ""}
          </span>
        </div>
      </div>
    </div>
  );
}
