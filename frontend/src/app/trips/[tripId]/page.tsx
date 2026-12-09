import type { Metadata } from "next";
import { Suspense } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { SiteShell } from "@/components/layout/SiteShell";
import { SavedTripDetailClient } from "@/components/trips/SavedTripDetailClient";
import { LoadingState } from "@/components/ui";

export const metadata: Metadata = {
  title: "Saved Trip Plan — Routefolio.",
  description:
    "View, edit, rename, refine, or share your saved Indian trip plan inside Routefolio.",
};

async function SavedTripLoader({ params }: { params: Promise<{ tripId: string }> }) {
  const { tripId } = await params;
  return (
    <ProtectedRoute allowedRoles={["USER", "ADMIN", "DEMO_USER"]}>
      <SavedTripDetailClient tripId={tripId} />
    </ProtectedRoute>
  );
}

export default function SavedTripPage({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  return (
    <SiteShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <LoadingState title="Opening your saved trip plan..." />
          </div>
        }
      >
        <SavedTripLoader params={params} />
      </Suspense>
    </SiteShell>
  );
}
