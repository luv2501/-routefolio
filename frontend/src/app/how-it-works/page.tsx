import type { Metadata } from "next";
import Link from "next/link";
import {
  CheckCircle2,
  Compass,
  Info,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  Wallet,
} from "lucide-react";
import { SiteShell } from "@/components/layout/SiteShell";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Eyebrow,
  buttonClasses,
} from "@/components/ui";

export const metadata: Metadata = {
  title: "How Routefolio. Works — Transparent Trip Planning",
  description:
    "Learn how Routefolio turns a destination or stay-and-travel budget into an editable Indian trip plan with opt-in personalization and zero real charges.",
};

const PLANNING_STEPS = [
  {
    number: "01",
    title: "Start with a place or an INR budget",
    description:
      "Browse 100 curated Indian destinations across 36 States and UTs, or start from your estimated stay-and-intercity travel budget and dates.",
    Icon: Compass,
  },
  {
    number: "02",
    title: "Shape your trip plan on your terms",
    description:
      "Edit stops manually anytime. Whenever you request AI suggestions, Routefolio prepares a proposed diff for you to review and apply explicitly.",
    Icon: SlidersHorizontal,
  },
  {
    number: "03",
    title: "Preview stays, transit, and open maps",
    description:
      "Compare sandbox hotels, trains, buses, and flights, inspect stop pins on open maps, and open turn-by-turn directions directly in Google Maps.",
    Icon: MapPin,
  },
] as const;

export default function HowItWorksPage() {
  return (
    <SiteShell>
      <div className="mx-auto max-w-5xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
        {/* Editorial Hero Header */}
        <header className="space-y-4">
          <Eyebrow>TRANSPARENCY &amp; PLANNING MODEL</Eyebrow>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-hero-heading max-w-2xl">
            How Routefolio. Works
          </h1>
          <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-ink-muted">
            Calm, transparent Indian travel planning built around realistic
            stay-and-travel ranges, consent-gated personalization, and honest sandbox
            inventory.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/plan"
              className={buttonClasses({ variant: "primary", size: "md" })}
            >
              Open Trip Planner →
            </Link>
            <Link
              href="/destinations"
              className={buttonClasses({ variant: "outline", size: "md" })}
            >
              Browse 100 Destinations
            </Link>
          </div>
        </header>

        {/* 3-Step Workflow Grid */}
        <section aria-labelledby="steps-heading" className="space-y-4">
          <h2 id="steps-heading" className="sr-only">
            Three planning steps
          </h2>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {PLANNING_STEPS.map(({ number, title, description, Icon }) => (
              <Card key={number} className="flex flex-col justify-between p-5 sm:p-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-terracotta tabular-nums">
                      STEP {number}
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-md bg-sage text-sage-fg">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                  </div>
                  <h3 className="font-display text-lg font-bold tracking-tight text-ink">
                    {title}
                  </h3>
                  <p className="text-xs leading-relaxed text-ink-muted">{description}</p>
                </div>
              </Card>
            ))}
          </div>
        </section>

        {/* Transparent Budget Scope & Sandbox Estimates */}
        <section aria-labelledby="budget-scope-heading" className="space-y-4">
          <Card>
            <CardHeader className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="warning" icon={<Info className="h-3.5 w-3.5" />}>
                  Sample Sandbox Estimates · ₹0 Real Charges
                </Badge>
              </div>
              <CardTitle id="budget-scope-heading" className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
                <span>How INR Budget Estimates Work</span>
              </CardTitle>
              <CardDescription>
                Every Budget, Balanced, and Comfort estimate covers accommodation plus
                intercity transit for two adults over the suggested trip duration.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              <div className="space-y-2 rounded-md border border-border-subtle bg-muted-surface p-4">
                <div className="font-semibold text-ink">Included in sample ranges</div>
                <ul className="space-y-1.5 text-ink-muted">
                  <li className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success"
                      aria-hidden="true"
                    />
                    <span>Sample Budget, Balanced, or Comfort stay tiers</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success"
                      aria-hidden="true"
                    />
                    <span>Round-trip intercity train, bus, or flight benchmarks</span>
                  </li>
                </ul>
              </div>

              <div className="space-y-2 rounded-md border border-border-subtle bg-muted-surface p-4">
                <div className="font-semibold text-ink">Excluded from sample ranges</div>
                <ul className="space-y-1.5 text-ink-muted">
                  <li className="flex items-start gap-2">
                    <Info
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning"
                      aria-hidden="true"
                    />
                    <span>Daily meals, cafés, shopping, and personal spending</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Info
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning"
                      aria-hidden="true"
                    />
                    <span>
                      Local cabs, ferries, guide fees, and monument entry tickets
                    </span>
                  </li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Privacy, AI Guardrails & Maps */}
        <section
          aria-labelledby="trust-heading"
          className="grid grid-cols-1 gap-5 md:grid-cols-2"
        >
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
                <CardTitle>Consent-First AI &amp; Privacy</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs leading-relaxed text-ink-muted">
              <p>
                Personalization is turned off until you explicitly opt in on your profile
                page. External AI requests receive only non-personal travel constraints
                such as season, stay tier, and destination—never your email, phone number,
                or account credentials.
              </p>
              <div className="flex flex-wrap gap-4 pt-1">
                <Link
                  href="/onboarding"
                  className="rf-focus rounded font-semibold text-brand underline underline-offset-2"
                >
                  Manage preferences →
                </Link>
                <Link
                  href="/legal/privacy"
                  className="rf-focus rounded text-ink-muted underline underline-offset-2 hover:text-ink"
                >
                  Privacy &amp; Consent
                </Link>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
                <CardTitle>Maps &amp; Sandbox Checkout</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs leading-relaxed text-ink-muted">
              <p>
                Stop coordinates open directly in Google Maps for live driving or transit
                navigation, paired with OpenStreetMap / OpenFreeMap pin previews inside
                the planner. Checkout uses deterministic sandbox simulation with ₹0 real
                financial charges.
              </p>
              <div className="flex flex-wrap gap-4 pt-1">
                <Link
                  href="/legal/terms"
                  className="rf-focus rounded font-semibold text-brand underline underline-offset-2"
                >
                  Sandbox Terms →
                </Link>
                <Link
                  href="/destinations"
                  className="rf-focus rounded text-ink-muted underline underline-offset-2 hover:text-ink"
                >
                  Explore catalog
                </Link>
              </div>
            </CardContent>
          </Card>
        </section>
      </div>
    </SiteShell>
  );
}
