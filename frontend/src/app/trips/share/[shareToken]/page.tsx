import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteShell } from "@/components/layout/SiteShell";
import { SharedTripClient } from "@/components/trips/SharedTripClient";
import { LoadingState } from "@/components/ui";

export const metadata: Metadata = {
  title: "Shared Trip Preview — Routefolio.",
  description: "Read-only privacy-safe shared Indian trip plan created with Routefolio.",
};

async function SharedTripLoader({ params }: { params: Promise<{ shareToken: string }> }) {
  const { shareToken } = await params;
  return <SharedTripClient shareToken={shareToken} />;
}

export default function SharedTripPage({
  params,
}: {
  params: Promise<{ shareToken: string }>;
}) {
  return (
    <SiteShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
            <LoadingState title="Loading shared trip preview..." />
          </div>
        }
      >
        <SharedTripLoader params={params} />
      </Suspense>
    </SiteShell>
  );
}
