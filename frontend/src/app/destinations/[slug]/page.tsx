import type { Metadata } from "next";
import { Suspense } from "react";
import { DestinationDetailClient } from "@/components/destinations/DestinationDetailClient";
import { SiteShell } from "@/components/layout/SiteShell";
import { LoadingState } from "@/components/ui";

export const metadata: Metadata = {
  title: "Destination Guide — Routefolio.",
  description:
    "Explore curated sights, seasonal travel timing, and sample sandbox stay-and-travel cost tiers for destinations across India.",
};

async function DestinationDetailLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <DestinationDetailClient slug={slug} />;
}

export default function DestinationDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <SiteShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
            <LoadingState title="Loading destination guide..." />
          </div>
        }
      >
        <DestinationDetailLoader params={params} />
      </Suspense>
    </SiteShell>
  );
}
