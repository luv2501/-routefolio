"use client";

import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { SiteShell } from "@/components/layout/SiteShell";
import { TripsListClient } from "@/components/trips/TripsListClient";

export default function TripsPage() {
  return (
    <SiteShell>
      <ProtectedRoute allowedRoles={["USER", "ADMIN", "DEMO_USER"]}>
        <TripsListClient />
      </ProtectedRoute>
    </SiteShell>
  );
}
