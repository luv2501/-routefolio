"use client";

import React from "react";
import {
  fetchRoadRouteGeometryBff,
  type RoadRouteGeometry,
} from "@/lib/discovery-api";

export interface RoadWaypointInput {
  lat: number;
  lng: number;
  label?: string;
}

/**
 * Fetches cached OSRM mainland road geometry for 2-8 ordered waypoints.
 * Falls back cleanly to null (preserving illustrative straight lines) on islands,
 * failed lookups, or single-pin views.
 */
export function useRoadRouteOverlay(params: {
  destinationSlug?: string | null;
  waypoints: RoadWaypointInput[];
  enabled?: boolean;
}): RoadRouteGeometry | null {
  const { destinationSlug, waypoints, enabled = true } = params;
  const [route, setRoute] = React.useState<RoadRouteGeometry | null>(null);

  const coordKey = waypoints
    .map((w) => `${w.lat.toFixed(4)},${w.lng.toFixed(4)}`)
    .join("|");

  React.useEffect(() => {
    if (!enabled || waypoints.length < 2 || waypoints.length > 8) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    const timer = window.setTimeout(() => {
      void fetchRoadRouteGeometryBff(
        {
          destinationSlug: destinationSlug ?? undefined,
          mode: "ROAD",
          waypoints,
        },
        controller.signal
      )
        .then((res) => {
          if (active) setRoute(res);
        })
        .catch(() => {
          if (active) setRoute(null);
        });
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, destinationSlug, coordKey]);

  return enabled && waypoints.length >= 2 && waypoints.length <= 8 ? route : null;
}
