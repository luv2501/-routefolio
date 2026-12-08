import type { Metadata } from "next";
import { Suspense } from "react";
import { SavedPlacesClient } from "@/components/destinations/SavedPlacesClient";
import { SiteShell } from "@/components/layout/SiteShell";
import { DestinationCardSkeleton } from "@/components/ui";

export const metadata: Metadata = {
  title: "Saved Places — Routefolio.",
  description:
    "View and manage your shortlisted Indian destinations across sessions with direct Trip Planner links.",
};

export default function SavedPlacesPage() {
  return (
    <SiteShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <DestinationCardSkeleton key={idx} />
              ))}
            </div>
          </div>
        }
      >
        <SavedPlacesClient />
      </Suspense>
    </SiteShell>
  );
}
