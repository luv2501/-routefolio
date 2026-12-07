"use client";

import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { MilestonePlaceholder } from "@/components/layout/MilestonePlaceholder";
import { SiteShell } from "@/components/layout/SiteShell";

export default function SavedPlacesPage() {
  return (
    <SiteShell>
      <ProtectedRoute allowedRoles={["USER", "ADMIN", "DEMO_USER"]}>
        <MilestonePlaceholder
          withoutShell
          eyebrow="SAVED COLLECTION · AUTHENTICATED"
          title="Saved Indian Destinations"
          description="Your wishlisted hill stations, heritage cities, beaches, and wildlife destinations will stay synced across cards and trip plans under your isolated account."
          badgeText="Saved Sync"
          primaryCtaHref="/destinations"
          primaryCtaLabel="Explore Destinations"
          secondaryCtaHref="/onboarding"
          secondaryCtaLabel="Profile & Preferences"
        />
      </ProtectedRoute>
    </SiteShell>
  );
}
