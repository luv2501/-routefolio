import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingDetailClient } from "@/components/bookings/BookingDetailClient";
import { SiteShell } from "@/components/layout/SiteShell";
import { LoadingState } from "@/components/ui";

export const metadata: Metadata = {
  title: "Booking Receipt — Routefolio.",
  description:
    "Review your simulated booking receipt, payment order history, or cancellation/refund status inside Routefolio.",
};

async function BookingDetailLoader({
  params,
}: {
  params: Promise<{ bookingId: string }>;
}) {
  const { bookingId } = await params;
  return <BookingDetailClient bookingId={bookingId} />;
}

export default function BookingDetailPage({
  params,
}: {
  params: Promise<{ bookingId: string }>;
}) {
  return (
    <SiteShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
            <LoadingState title="Loading booking receipt..." />
          </div>
        }
      >
        <BookingDetailLoader params={params} />
      </Suspense>
    </SiteShell>
  );
}
