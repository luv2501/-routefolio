"use client";

import dynamic from "next/dynamic";
import type { RoutefolioMapProps } from "./RoutefolioMap";
import { Skeleton } from "@/components/ui";

const RoutefolioMapDynamic = dynamic(() => import("./RoutefolioMap"), {
  ssr: false,
  loading: () => (
    <div className="rounded-xl border border-border-subtle bg-surface p-4 space-y-3">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="h-7 w-20" />
      </div>
      <Skeleton className="h-72 w-full rounded-lg" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  ),
});

export function LazyRoutefolioMap(props: RoutefolioMapProps) {
  return <RoutefolioMapDynamic {...props} />;
}

export type { MapPinItem, MapPinKind, RoutefolioMapProps } from "./RoutefolioMap";
