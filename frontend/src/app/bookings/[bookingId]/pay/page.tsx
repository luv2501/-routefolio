import type { Metadata } from "next";
import { Suspense } from "react";
import { SimulatedPaymentClient } from "@/components/bookings/SimulatedPaymentClient";
import { SiteShell } from "@/components/layout/SiteShell";
import { LoadingState } from "@/components/ui";

export const metadata: Metadata = {
  title: "Simulated Payment Gateway — Routefolio.",
  description:
    "Test deterministic payment outcomes inside Routefolio's ₹0 internal sandbox simulator with zero real charges.",
};

async function PaymentPageLoader({
  params,
}: {
  params: Promise<{ bookingId: string }>;
}) {
  const { bookingId } = await params;
  return <SimulatedPaymentClient bookingId={bookingId} />;
}

export default function SimulatedPaymentPage({
  params,
}: {
  params: Promise<{ bookingId: string }>;
}) {
  return (
    <SiteShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
            <LoadingState title="Loading simulated payment gateway..." />
          </div>
        }
      >
        <PaymentPageLoader params={params} />
      </Suspense>
    </SiteShell>
  );
}
