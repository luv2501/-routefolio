import type { Metadata } from "next";
import { Suspense } from "react";
import { DestinationDirectoryClient } from "@/components/destinations/DestinationDirectoryClient";
import { SiteShell } from "@/components/layout/SiteShell";
import { DestinationCardSkeleton } from "@/components/ui";

export const metadata: Metadata = {
  title: "Curated Indian Destinations — Routefolio.",
  description:
    "Browse 100 curated Indian destinations across Himalayan passes, southern hills, beaches, heritage cities, and islands with sample stay-and-travel budget ranges.",
};

export default function DestinationsPage() {
  return (
    <SiteShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6 sm:py-12">
            <div className="space-y-2 max-w-xl">
              <div className="h-3 w-28 rounded bg-[var(--skeleton-bg)] animate-pulse" />
              <div className="h-9 w-80 max-w-full rounded bg-[var(--skeleton-bg)] animate-pulse" />
            </div>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <DestinationCardSkeleton key={idx} />
              ))}
            </div>
          </div>
        }
      >
        <DestinationDirectoryClient />
      </Suspense>
    </SiteShell>
  );
}
