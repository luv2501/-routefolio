import { MilestonePlaceholder } from "@/components/layout/MilestonePlaceholder";

export default function LegalPrivacyPage() {
  return (
    <MilestonePlaceholder
      eyebrow="PRIVACY & DATA ISOLATION"
      title="Privacy & Consent"
      description="Authentication uses HttpOnly cookies with strict per-user data isolation. Travel personalization is stored only with explicit opt-in consent and can be cleared anytime. Guest drafts expire after 48 hours and isolated demo accounts expire after 24 hours."
      badgeText="Verified Security Baseline"
      primaryCtaHref="/onboarding"
      primaryCtaLabel="Manage My Preferences"
      secondaryCtaHref="/login"
      secondaryCtaLabel="Sign In Options"
    />
  );
}
