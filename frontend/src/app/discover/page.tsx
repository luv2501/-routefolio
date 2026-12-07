import { MilestonePlaceholder } from "@/components/layout/MilestonePlaceholder";

export default function DiscoverPage() {
  return (
    <MilestonePlaceholder
      eyebrow="SANDBOX INVENTORY · STAYS & TRANSPORT"
      title="Stays & Transport Discovery"
      description="Compare sample hotels, trains, buses, and domestic flights alongside interactive OpenFreeMap pins. All listings remain clearly labeled as Sandbox Inventory with no live booking charges."
      badgeText="Sandbox Preview"
      primaryCtaHref="/plan"
      primaryCtaLabel="Open Trip Planner"
      secondaryCtaHref="/legal/terms"
      secondaryCtaLabel="Read Sandbox Terms"
    />
  );
}
