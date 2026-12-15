import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminBookingsClient } from "@/components/admin/AdminBookingsClient";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { SiteShell } from "@/components/layout/SiteShell";
import { LoadingState } from "@/components/ui";

export const metadata: Metadata = {
  title: "Admin Bookings — Routefolio.",
  description: "Inspect and manage simulated platform bookings as an administrator.",
};

export default function AdminBookingsPage() {
  return (
    <SiteShell>
      <ProtectedRoute allowedRoles={["ADMIN"]} disallowDemo>
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
              <LoadingState title="Loading admin bookings..." />
            </div>
          }
        >
          <AdminBookingsClient />
        </Suspense>
      </ProtectedRoute>
    </SiteShell>
  );
}
