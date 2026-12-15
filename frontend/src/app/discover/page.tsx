import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscoverWorkspaceClient } from "@/components/discovery/DiscoverWorkspaceClient";
import { SiteShell } from "@/components/layout/SiteShell";
import { LoadingState } from "@/components/ui";

export const metadata: Metadata = {
  title: "Compare Stays & Intercity Travel — Routefolio.",
  description:
    "Explore sample stays, flights, trains, and buses across 100 Indian destinations with honest sandbox INR quotes.",
};

export default function DiscoverPage() {
  return (
    <SiteShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <LoadingState title="Loading sandbox stays and travel routes..." />
          </div>
        }
      >
        <DiscoverWorkspaceClient />
      </Suspense>
    </SiteShell>
  );
}
