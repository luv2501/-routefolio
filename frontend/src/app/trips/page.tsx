"use client";

import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { MilestonePlaceholder } from "@/components/layout/MilestonePlaceholder";
import { SiteShell } from "@/components/layout/SiteShell";

export default function TripsPage() {
  return (
    <SiteShell>
      <ProtectedRoute allowedRoles={["USER", "ADMIN", "DEMO_USER"]}>
        <MilestonePlaceholder
          withoutShell
          eyebrow="YOUR WORKSPACE · AUTHENTICATED"
          title="My Trip Plans"
          description="Your saved trip plans, AI Copilot suggestions requiring approval, and sandbox booking references will appear here with strict per-account isolation."
          badgeText="Account Workspace"
          primaryCtaHref="/plan"
          primaryCtaLabel="Open Planner & Drafts"
          secondaryCtaHref="/onboarding"
          secondaryCtaLabel="Profile & Preferences"
        />
      </ProtectedRoute>
    </SiteShell>
  );
}
