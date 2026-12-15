import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminOverviewClient } from "@/components/admin/AdminOverviewClient";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { SiteShell } from "@/components/layout/SiteShell";
import { LoadingState } from "@/components/ui";

export const metadata: Metadata = {
  title: "Admin Overview — Routefolio.",
  description:
    "RBAC-protected administrator metrics and audit log summary for Routefolio.",
};

export default function AdminPage() {
  return (
    <SiteShell>
      <ProtectedRoute allowedRoles={["ADMIN"]} disallowDemo>
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
              <LoadingState title="Loading admin overview..." />
            </div>
          }
        >
          <AdminOverviewClient />
        </Suspense>
      </ProtectedRoute>
    </SiteShell>
  );
}
