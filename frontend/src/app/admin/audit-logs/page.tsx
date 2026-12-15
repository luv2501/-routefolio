import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminAuditLogsClient } from "@/components/admin/AdminAuditLogsClient";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { SiteShell } from "@/components/layout/SiteShell";
import { LoadingState } from "@/components/ui";

export const metadata: Metadata = {
  title: "Admin Audit Logs — Routefolio.",
  description: "Review immutable audit logs across bookings, payments, and inventory.",
};

export default function AdminAuditLogsPage() {
  return (
    <SiteShell>
      <ProtectedRoute allowedRoles={["ADMIN"]} disallowDemo>
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
              <LoadingState title="Loading audit logs..." />
            </div>
          }
        >
          <AdminAuditLogsClient />
        </Suspense>
      </ProtectedRoute>
    </SiteShell>
  );
}
