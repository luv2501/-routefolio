import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingsDashboardClient } from "@/components/bookings/BookingsDashboardClient";
import { SiteShell } from "@/components/layout/SiteShell";
import { LoadingState } from "@/components/ui";

export const metadata: Metadata = {
  title: "My Bookings — Routefolio.",
  description:
    "View active holds, confirmed sandbox reservations, simulated payment status, and cancellation details inside Routefolio.",
};

export default function BookingsDashboardPage() {
  return (
    <SiteShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
            <LoadingState title="Loading bookings dashboard..." />
          </div>
        }
      >
        <BookingsDashboardClient />
      </Suspense>
    </SiteShell>
  );
}
