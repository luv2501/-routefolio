import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminInventoryClient } from "@/components/admin/AdminInventoryClient";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { SiteShell } from "@/components/layout/SiteShell";
import { LoadingState } from "@/components/ui";

export const metadata: Metadata = {
  title: "Admin Inventory — Routefolio.",
  description: "Manage sandbox hotel & transport inventory status and paise rates.",
};

export default function AdminInventoryPage() {
  return (
    <SiteShell>
      <ProtectedRoute allowedRoles={["ADMIN"]} disallowDemo>
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
              <LoadingState title="Loading inventory portal..." />
            </div>
          }
        >
          <AdminInventoryClient />
        </Suspense>
      </ProtectedRoute>
    </SiteShell>
  );
}
