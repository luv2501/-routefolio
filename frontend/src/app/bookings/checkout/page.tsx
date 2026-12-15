import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingCheckoutClient } from "@/components/bookings/BookingCheckoutClient";
import { SiteShell } from "@/components/layout/SiteShell";
import { LoadingState } from "@/components/ui";

export const metadata: Metadata = {
  title: "Simulated Checkout — Routefolio.",
  description:
    "Review your selected sandbox stay and transport corridor and place a 15-minute simulated hold inside Routefolio.",
};

export default function BookingCheckoutPage() {
  return (
    <SiteShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
            <LoadingState title="Loading simulated checkout..." />
          </div>
        }
      >
        <BookingCheckoutClient />
      </Suspense>
    </SiteShell>
  );
}
