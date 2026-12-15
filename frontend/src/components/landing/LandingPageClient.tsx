"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { SiteShell } from "@/components/layout/SiteShell";
import { Badge, Button, Card, Eyebrow, buttonClasses } from "@/components/ui";
import { HeroPlannerCard } from "@/components/landing/HeroPlannerCard";
import { FeaturedDestinationsSection } from "@/components/landing/FeaturedDestinationsSection";

const HOW_IT_WORKS_STEPS = [
  {
    number: "01",
    title: "Pick a place or a budget",
    description:
      "Choose from 100 handpicked Indian destinations or enter your stay and travel budget to see tailored options.",
  },
  {
    number: "02",
    title: "Shape your trip plan",
    description:
      "Reorder stops yourself, ask the assistant for ideas, and review every suggested change before updating your plan.",
  },
  {
    number: "03",
    title: "Browse stays, travel & maps",
    description:
      "Compare sample hotels, trains, buses, and flights, see your stops on a map, and open directions in Google Maps.",
  },
] as const;

export function LandingPageClient() {
  const [previewApplied, setPreviewApplied] = React.useState(false);

  return (
    <SiteShell>
      <div className="mx-auto max-w-6xl space-y-14 px-4 py-7 sm:space-y-20 sm:px-6 sm:py-10 min-w-0">
        {/* 1. Split Editorial Hero + Interactive Dual-Mode Planner */}
        <section id="top" className="min-w-0">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
            <div className="space-y-6 lg:col-span-6 min-w-0">
              <div className="space-y-3">
                <Eyebrow>THE ART OF EXPLORING INDIA</Eyebrow>
                <h1 className="font-display text-[32px] sm:text-[38px] lg:text-[42px] xl:text-[44px] font-bold tracking-tight leading-[1.09] text-hero-heading">
                  <span className="md:block">Go somewhere.</span>{" "}
                  <span className="md:block">Make it yours.</span>
                </h1>
                <p className="max-w-lg text-[15px] sm:text-base leading-relaxed text-ink-muted">
                  Personalized journeys. Thoughtful trip plans. One place to plan it all.
                </p>
              </div>

              <HeroPlannerCard />
            </div>

            <div className="space-y-2 lg:col-span-6 min-w-0">
              <figure className="space-y-2">
                <div className="relative aspect-[4/4.2] w-full overflow-hidden rounded-xl border border-border-subtle bg-muted-surface">
                  <Image
                    src="/images/hero/munnar-tea-plantation-hero.jpg"
                    alt="Munnar emerald green tea plantations draped across hills in Kerala"
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    className="object-cover"
                  />
                </div>
                <figcaption className="text-[11px] text-ink-muted">
                  Munnar Tea Plantations, Kerala
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* 2. Featured Curated Indian Destinations */}
        <FeaturedDestinationsSection />

        {/* 3. AI Trip Planner Introduction */}
        <section id="ai-planner" className="min-w-0">
          <Card className="rounded-xl p-6 sm:p-8">
            <div className="grid grid-cols-1 items-center gap-7 lg:grid-cols-12 lg:gap-8">
              <div className="space-y-5 lg:col-span-7 min-w-0">
                <div className="space-y-2.5">
                  <Eyebrow>THOUGHTFUL PLANNING</Eyebrow>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-hero-heading">
                    Less planning. More exploring.
                  </h2>
                  <p className="text-sm leading-relaxed text-ink-muted">
                    Build a clear day-by-day trip plan across India from a destination or
                    a stay-and-travel budget. Edit stops yourself, review every suggested
                    change before saving, and open directions in Google Maps.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/plan"
                    className={buttonClasses({ variant: "primary", size: "md" })}
                  >
                    Start AI trip planner
                  </Link>
                  <span className="text-xs text-ink-muted">
                    Preview booking &amp; instant checkout · No real charges
                  </span>
                </div>
              </div>

              {/* Clearly Labeled Interactive Preview Card */}
              <div className="space-y-3 rounded-lg border border-border-subtle bg-muted-surface p-4 lg:col-span-5 min-w-0">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-ink">Sample Preview · Day 02</span>
                  <Badge variant={previewApplied ? "success" : "sage"}>
                    {previewApplied ? "Preview Approved" : "Preview Example"}
                  </Badge>
                </div>

                <Card className="space-y-2 p-3.5 text-xs">
                  <div className="font-semibold text-ink">
                    Move Amber Fort visit to 08:00
                  </div>
                  <p className="leading-relaxed text-ink-muted">
                    {previewApplied
                      ? "Updated in this interactive preview only. Saved trip plans always require your approval."
                      : "Enjoy quieter morning hours and stay on pace for your afternoon city walk."}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="sm"
                      variant={previewApplied ? "secondary" : "primary"}
                      onClick={() => setPreviewApplied(true)}
                    >
                      {previewApplied ? "Applied to preview" : "Apply change"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPreviewApplied(false)}
                    >
                      Keep mine
                    </Button>
                  </div>
                </Card>

                <Card className="flex items-center justify-between gap-3 p-3 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-ink">
                      Jaipur Rail + Courtyard Stay
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      Sample stay &amp; rail estimate · 3 nights · 2 travelers
                    </div>
                  </div>
                  <div className="shrink-0 text-right space-y-0.5">
                    <div className="font-bold text-ink tabular-nums">₹12,400</div>
                    <Badge variant="info">PREVIEW</Badge>
                  </div>
                </Card>

                <p className="text-[11px] text-ink-muted">
                  Interactive UI preview only — generate real trip plans in the planner.
                </p>
              </div>
            </div>
          </Card>
        </section>

        {/* 4. Concise 3-Step How Routefolio Works */}
        <section id="how-it-works" className="space-y-6 min-w-0">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-xl space-y-1.5">
              <Eyebrow>HOW ROUTEFOLIO WORKS</Eyebrow>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink">
                Three calm steps from idea to trip plan.
              </h2>
            </div>

            <Link
              href="/how-it-works"
              className="rf-focus shrink-0 rounded text-xs font-semibold text-brand underline underline-offset-2 hover:opacity-85 transition-opacity"
            >
              Read planning guide →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
            {HOW_IT_WORKS_STEPS.map((step) => (
              <Card key={step.number} className="space-y-2 p-5 sm:p-6">
                <div className="text-xs font-bold text-terracotta tabular-nums">
                  {step.number}
                </div>
                <h3 className="font-display text-lg font-bold tracking-tight text-ink">
                  {step.title}
                </h3>
                <p className="text-xs leading-relaxed text-ink-muted">
                  {step.description}
                </p>
              </Card>
            ))}
          </div>
        </section>
      </div>
    </SiteShell>
  );
}
