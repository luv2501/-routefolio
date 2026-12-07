import { MilestonePlaceholder } from "@/components/layout/MilestonePlaceholder";

export default function LegalTermsPage() {
  return (
    <MilestonePlaceholder
      eyebrow="₹0 SANDBOX DISCLOSURE"
      title="Sandbox Terms & Attributions"
      description="All stays, trains, flights, buses, and checkout flows shown in Routefolio are deterministic sandbox previews with ₹0 real charges. Real card numbers, CVVs, or UPI credentials are never requested. Photography is sourced from Wikimedia Commons under open licenses."
      badgeText="Strict ₹0 Sandbox"
      primaryCtaHref="/destinations"
      primaryCtaLabel="Explore Destinations"
      secondaryCtaHref="/how-it-works"
      secondaryCtaLabel="How It Works"
    />
  );
}
