"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  Heart,
  HelpCircle,
  LogOut,
  MapPin,
  MoreHorizontal,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Train,
  User,
} from "lucide-react";
import { RoutefolioLogo } from "@/components/brand/RoutefolioLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  DestinationCardSkeleton,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  ErrorState,
  Eyebrow,
  Field,
  Input,
  LoadingState,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  Textarea,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TripPlanStopSkeleton,
} from "@/components/ui";

const TOKEN_SWATCHES = [
  {
    name: "Canvas",
    token: "--bg-canvas",
    light: "#FAF8F4",
    dark: "#0F1412",
    swatchClass: "bg-canvas",
  },
  {
    name: "Surface",
    token: "--bg-surface",
    light: "#FFFFFF",
    dark: "#161E1B",
    swatchClass: "bg-surface",
  },
  {
    name: "Muted",
    token: "--bg-muted",
    light: "#F1EFE9",
    dark: "#1F2924",
    swatchClass: "bg-muted-surface",
  },
  {
    name: "Border",
    token: "--border-subtle",
    light: "#E2DED4",
    dark: "#32403A",
    swatchClass: "bg-border-subtle",
  },
  {
    name: "Primary",
    token: "--primary",
    light: "#173F35",
    dark: "#4FB396",
    swatchClass: "bg-brand",
  },
  {
    name: "Soft Sage",
    token: "--secondary",
    light: "#E6EDE9",
    dark: "#1E332C",
    swatchClass: "bg-sage",
  },
  {
    name: "Terracotta",
    token: "--accent",
    light: "#B45324",
    dark: "#E08A5E",
    swatchClass: "bg-terracotta",
  },
  {
    name: "Skeleton",
    token: "--skeleton-bg",
    light: "#EAE6DC",
    dark: "#2A3832",
    swatchClass: "bg-[var(--skeleton-bg)]",
  },
] as const;

const PREVIEW_DESTINATIONS = [
  {
    slug: "jaipur",
    name: "Jaipur",
    state: "Rajasthan",
    category: "Heritage · Oct–Mar",
    budget: "₹12,400",
    sampleMeta: "Sample estimate · 3 nights · 2 adults",
    reason: "Direct overnight rail & heritage courtyard stays fit balanced budgets.",
    image: "/images/destinations/jaipur-hawa-mahal.jpg",
    alt: "Facade of Hawa Mahal in Jaipur, Rajasthan",
    credit: "Photo: Wikimedia Commons · Public Domain",
  },
  {
    slug: "udaipur",
    name: "Udaipur",
    state: "Rajasthan",
    category: "Lakes & Palaces · Sep–Mar",
    budget: "₹15,200",
    sampleMeta: "Sample estimate · 3 nights · 2 adults",
    reason: "Calm lakeside promenades and evening boat views across Lake Pichola.",
    image: "/images/destinations/udaipur-lake-pichola.jpg",
    alt: "Lake Pichola shoreline and historic ghats in Udaipur, Rajasthan",
    credit: "Photo: Vyacheslav Argenberg · CC BY 4.0",
  },
  {
    slug: "munnar",
    name: "Munnar",
    state: "Kerala",
    category: "Tea Hills · Sep–May",
    budget: "₹14,500",
    sampleMeta: "Sample estimate · 3 nights · 2 adults",
    reason: "Scenic misty tea terraces and highland drives 4 hours from Kochi.",
    image: "/images/hero/munnar-tea-plantation-hero.jpg",
    alt: "Emerald green tea plantations across hills in Munnar, Kerala",
    credit: "Photo: Shameemadhikarath · CC BY-SA 4.0",
  },
] as const;

function GoogleGIcon() {
  return (
    <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function ThemeComparisonCard({ mode }: { mode: "light" | "dark" }) {
  return (
    <div
      className={`${mode} rounded-xl border border-border-subtle bg-canvas p-5 text-ink space-y-4`}
    >
      <div className="flex items-center justify-between gap-2">
        <RoutefolioLogo wordmarkClassName="font-display text-lg font-bold tracking-tight" />
        <Badge variant="sage">
          {mode === "light" ? "Light Theme · Ivory" : "Dark Theme · Deccan Night"}
        </Badge>
      </div>

      <div className="space-y-1.5">
        <Eyebrow>THE ART OF EXPLORING INDIA</Eyebrow>
        <h3 className="font-display text-2xl font-bold tracking-tight text-hero-heading">
          Go somewhere. Make it yours.
        </h3>
        <p className="text-xs leading-relaxed text-ink-muted">
          Personalized journeys. Thoughtful trip plans. One place to plan it all.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button size="sm">Plan my trip</Button>
        <Button variant="secondary" size="sm">
          Demo Only
        </Button>
        <Button variant="outline" size="sm">
          Explore
        </Button>
      </div>

      <Card className="p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-ink">Jaipur · 3 Nights · 2 Adults</span>
          <Badge variant="success" icon={<CheckCircle2 className="h-3 w-3" />}>
            CONFIRMED
          </Badge>
        </div>
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span>Sample stay &amp; travel</span>
          <span className="font-semibold text-ink tabular-nums">₹12,400</span>
        </div>
      </Card>
    </div>
  );
}

export function DesignSystemPreviewClient() {
  const [stayTier, setStayTier] = React.useState("BALANCED");
  const [transportMode, setTransportMode] = React.useState("TRAIN");
  const [savedSlugs, setSavedSlugs] = React.useState<string[]>(["jaipur"]);
  const [stopApproved, setStopApproved] = React.useState(false);
  const [originCity, setOriginCity] = React.useState("Lucknow");
  const [demoPhone, setDemoPhone] = React.useState("9000000001");
  const [tripNote, setTripNote] = React.useState("");
  const [buttonLoading, setButtonLoading] = React.useState(false);

  function toggleSaved(slug: string) {
    setSavedSlugs((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug]
    );
  }

  function simulateLoading() {
    setButtonLoading(true);
    window.setTimeout(() => setButtonLoading(false), 1200);
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Top Dev Preview Header */}
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="rf-focus inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:border-border-strong hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Home</span>
            </Link>
            <div className="flex items-center gap-2.5 min-w-0">
              <RoutefolioLogo showWordmark={false} markClassName="h-6 w-6" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-base font-bold tracking-tight">
                    Routefolio. UI Kit
                  </span>
                  <Badge variant="terracotta">Dev Only · M3.1</Badge>
                </div>
                <p className="truncate text-[11px] text-ink-muted">
                  Deccan Forest &amp; Limestone · Bricolage Grotesque + Plus Jakarta Sans
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rf-focus rounded-md border border-border-subtle bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:border-border-strong hover:bg-muted-surface"
            >
              Check /login
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-12 px-4 py-8 sm:px-6 sm:py-10">
        {/* 01 · Brand Signature, Typography & Palette */}
        <section className="space-y-4">
          <div className="space-y-1">
            <Eyebrow>01 · Brand Signature, Typography &amp; Tokens</Eyebrow>
            <h1 className="font-display text-3xl sm:text-[40px] font-bold tracking-tight leading-tight text-hero-heading">
              Go somewhere. Make it yours.
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
              Editorial travel magazine calm paired with crisp SaaS structure. All
              headings and wordmarks use{" "}
              <span className="font-semibold text-ink">Bricolage Grotesque</span>; all UI
              copy, buttons, forms, and tabular INR amounts use{" "}
              <span className="font-semibold text-ink">Plus Jakarta Sans</span>.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Card className="lg:col-span-5 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <RoutefolioLogo />
                <span className="text-[11px] text-ink-muted">Logo Lock · M0.4</span>
              </div>
              <div className="space-y-2 border-t border-border-subtle pt-4">
                <Eyebrow>THE ART OF EXPLORING INDIA</Eyebrow>
                <h2 className="font-display text-2xl font-bold tracking-tight">
                  Somewhere worth going.
                </h2>
                <h3 className="font-display text-lg font-semibold tracking-tight">
                  Three calm steps from idea to trip plan.
                </h3>
                <p className="text-sm text-ink-muted">
                  Sample stay + travel total:{" "}
                  <span className="font-semibold text-ink tabular-nums">
                    ₹14,500 · 14 Nov – 18 Nov (4 nights)
                  </span>
                </p>
              </div>
            </Card>

            <Card className="lg:col-span-7 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink">
                  Deccan Forest &amp; Limestone Swatches
                </span>
                <span className="text-[11px] text-ink-muted">WCAG 2.1 AA Verified</span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {TOKEN_SWATCHES.map((swatch) => (
                  <div
                    key={swatch.token}
                    className="rounded-md border border-border-subtle bg-canvas p-2.5 space-y-2"
                  >
                    <div
                      className={`h-8 w-full rounded border border-border-subtle ${swatch.swatchClass}`}
                    />
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-ink">{swatch.name}</div>
                      <div className="font-mono text-[10px] text-ink-muted tabular-nums">
                        {swatch.light} / {swatch.dark}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </section>

        {/* 02 · Side-by-Side Light & Dark Parity Check */}
        <section className="space-y-4">
          <div className="space-y-1">
            <Eyebrow>02 · Simultaneous Light &amp; Dark Theme Parity</Eyebrow>
            <p className="text-xs text-ink-muted">
              Both cards below lock explicit <code className="font-mono">.light</code> and{" "}
              <code className="font-mono">.dark</code> tokens for instant side-by-side
              inspection, while the header toggle switches the entire page and Radix
              portals.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <ThemeComparisonCard mode="light" />
            <ThemeComparisonCard mode="dark" />
          </div>
        </section>

        {/* 03 · Buttons & Honesty Badges */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7 p-5 space-y-4">
            <div className="space-y-1">
              <Eyebrow>03 · Buttons &amp; Interactive States</Eyebrow>
              <p className="text-xs text-ink-muted">
                6px radius, 1px borders, clear focus ring, and non-blocking loading
                feedback.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="primary">Plan my trip</Button>
              <Button variant="secondary">Secondary Sage</Button>
              <Button variant="accent">Terracotta Accent</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Delete Trip</Button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 border-t border-border-subtle pt-3.5">
              <Button size="sm" variant="primary">
                Small Action
              </Button>
              <Button
                size="md"
                variant="outline"
                isLoading={buttonLoading}
                loadingText="Saving..."
                onClick={simulateLoading}
              >
                {buttonLoading ? "Saving..." : "Trigger Loading State"}
              </Button>
              <Button size="md" variant="primary" disabled>
                Disabled
              </Button>
              <Button size="icon" variant="outline" aria-label="Filter destinations">
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button variant="google" className="min-h-[42px]">
                <GoogleGIcon />
                <span>Sign in with Google</span>
              </Button>
            </div>
          </Card>

          <Card className="lg:col-span-5 p-5 space-y-4">
            <div className="space-y-1">
              <Eyebrow>04 · Badges &amp; Honesty Labels</Eyebrow>
              <p className="text-xs text-ink-muted">
                Status always pairs semantic contrast with explicit copy and Lucide icons.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge variant="info" icon={<ShieldCheck className="h-3 w-3" />}>
                Sandbox Inventory
              </Badge>
              <Badge variant="sage" icon={<Sparkles className="h-3 w-3" />}>
                AI Estimate
              </Badge>
              <Badge variant="sage">Demo Only</Badge>
              <Badge variant="success" icon={<CheckCircle2 className="h-3 w-3" />}>
                CONFIRMED
              </Badge>
              <Badge variant="warning" icon={<Clock className="h-3 w-3" />}>
                HELD · 14m
              </Badge>
              <Badge variant="danger" icon={<AlertTriangle className="h-3 w-3" />}>
                FAILED
              </Badge>
              <Badge variant="terracotta">Featured Route</Badge>
              <Badge variant="outline">Heritage · Oct–Mar</Badge>
            </div>

            <p className="rounded-md border border-border-subtle bg-muted-surface p-3 text-[11px] leading-relaxed text-ink-muted">
              Estimated stay and travel costs only — does not include food, local cabs, or
              sightseeing tickets.
            </p>
          </Card>
        </section>

        {/* 05 · Inputs, Selects, Dialog, Dropdown & Tooltip */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7 p-5 space-y-4">
            <Eyebrow>05 · Inputs, Fields &amp; Accessible Radix Selects</Eyebrow>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                label="Starting city"
                htmlFor="preview-origin"
                hint="Major Indian rail or airport hub"
              >
                <Input
                  id="preview-origin"
                  value={originCity}
                  onChange={(e) => setOriginCity(e.target.value)}
                  leadingIcon={<Search className="h-4 w-4" />}
                  placeholder="Where are you starting?"
                />
              </Field>

              <Field
                label="Demo phone number"
                htmlFor="preview-demo-phone"
                hint="Isolated 24h demo account"
              >
                <Input
                  id="preview-demo-phone"
                  type="tel"
                  prefixAddon="+91"
                  value={demoPhone}
                  onChange={(e) => setDemoPhone(e.target.value)}
                  className="tabular-nums"
                />
              </Field>

              <Field label="Stay tier preference">
                <Select value={stayTier} onValueChange={setStayTier}>
                  <SelectTrigger aria-label="Stay tier">
                    <SelectValue placeholder="Choose stay tier" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel>Stay Tier</SelectLabel>
                      <SelectItem value="BUDGET">Budget Homestays</SelectItem>
                      <SelectItem value="BALANCED">Balanced Boutique</SelectItem>
                      <SelectItem value="COMFORT">Comfort Heritage</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Preferred transport mode">
                <Select value={transportMode} onValueChange={setTransportMode}>
                  <SelectTrigger aria-label="Transport mode">
                    <SelectValue placeholder="Choose mode" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ANY">Any (Rail, Flight, Bus)</SelectItem>
                    <SelectItem value="TRAIN">Overnight Express Train</SelectItem>
                    <SelectItem value="FLIGHT">Domestic Flight</SelectItem>
                    <SelectItem value="BUS">Intercity AC Coach</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                label="Budget input (Validation example)"
                htmlFor="preview-budget-err"
                error="Minimum stay + transport budget is ₹3,000 for 2 nights."
              >
                <Input
                  id="preview-budget-err"
                  hasError
                  prefixAddon="INR"
                  defaultValue="1500"
                  className="tabular-nums"
                />
              </Field>

              <Field label="Personal trip plan note" htmlFor="preview-note">
                <Textarea
                  id="preview-note"
                  value={tripNote}
                  onChange={(e) => setTripNote(e.target.value)}
                  placeholder="Prefer early morning fort visits and vegetarian breakfast..."
                  className="min-h-[40px]"
                />
              </Field>
            </div>
          </Card>

          <Card className="lg:col-span-5 p-5 space-y-4">
            <Eyebrow>06 · Dialogs, Dropdowns &amp; Tooltips</Eyebrow>
            <p className="text-xs text-ink-muted">
              Powered by Radix UI primitives with keyboard Escape/Arrow support, focus
              traps, and Deccan Forest surface styling.
            </p>

            {/* Dialog Demo */}
            <div className="rounded-lg border border-border-subtle bg-muted-surface p-4 space-y-2.5">
              <div className="text-xs font-semibold text-ink">
                Accessible Modal Dialog
              </div>
              <p className="text-xs text-ink-muted">
                Used for AI Copilot trip diff approval, booking confirmation, and
                destructive account actions.
              </p>
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="primary" size="sm">
                    Open Trip Approval Dialog
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Apply AI Trip Plan Suggestion?</DialogTitle>
                    <DialogDescription>
                      Shift Amber Fort &amp; Maota Lake from 09:30 to 08:00 to avoid peak
                      afternoon heat. Your existing Day 2 schedule remains untouched.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="mt-4 rounded-lg border border-border-subtle bg-muted-surface p-3.5 text-xs space-y-1">
                    <div className="font-semibold text-ink">Day 01 · Morning Window</div>
                    <div className="text-ink-muted tabular-nums">
                      09:30 – 12:30 →{" "}
                      <span className="font-semibold text-brand">08:00 – 11:00</span>
                    </div>
                  </div>
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button variant="outline">Discard</Button>
                    </DialogClose>
                    <DialogClose asChild>
                      <Button variant="primary" onClick={() => setStopApproved(true)}>
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Approve Edit</span>
                      </Button>
                    </DialogClose>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>

            {/* Dropdown & Tooltips */}
            <div className="rounded-lg border border-border-subtle bg-muted-surface p-4 space-y-3">
              <div className="text-xs font-semibold text-ink">
                Dropdown Menu &amp; Accessible Tooltips
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm">
                      <User className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Account</span>
                      <ChevronDown
                        className="h-3.5 w-3.5 text-ink-muted"
                        aria-hidden="true"
                      />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuLabel>Traveler Menu</DropdownMenuLabel>
                    <DropdownMenuGroup>
                      <DropdownMenuItem>
                        <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>My Trip Plans</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem>
                        <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Saved Places</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem>
                        <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Consent &amp; Preferences</span>
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem destructive>
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sign out</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="rf-focus inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-border-strong cursor-pointer tabular-nums"
                    >
                      <span>Est. ₹12,400</span>
                      <HelpCircle
                        className="h-3.5 w-3.5 text-ink-muted"
                        aria-hidden="true"
                      />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    Estimated stay and travel costs only — does not include food, local
                    cabs, or sightseeing tickets.
                  </TooltipContent>
                </Tooltip>
              </div>
            </div>
          </Card>
        </section>

        {/* 07 · Editorial Cards with Authentic Indian Photography */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="space-y-1">
              <Eyebrow>07 · Domain Cards &amp; Authentic Indian Photography</Eyebrow>
              <h2 className="font-display text-2xl font-bold tracking-tight">
                Destination, Trip Plan Stop &amp; Sandbox Booking Cards
              </h2>
            </div>
            <span className="text-xs text-ink-muted">
              Hover images remain calm (`scale-102.5` respects reduced motion)
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {PREVIEW_DESTINATIONS.map((dest) => {
              const isSaved = savedSlugs.includes(dest.slug);
              return (
                <Card
                  key={dest.slug}
                  variant="interactive"
                  className="group overflow-hidden flex flex-col"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted-surface">
                    <Image
                      src={dest.image}
                      alt={dest.alt}
                      fill
                      sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.025]"
                    />
                    <div className="absolute left-3.5 top-3.5">
                      <Badge variant="outline" className="bg-surface/95">
                        {dest.category}
                      </Badge>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleSaved(dest.slug)}
                      aria-pressed={isSaved}
                      aria-label={
                        isSaved ? `Remove ${dest.name} from saved` : `Save ${dest.name}`
                      }
                      className="rf-focus absolute right-3.5 top-3.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-surface text-ink transition-colors hover:border-border-strong cursor-pointer"
                    >
                      <Heart
                        className={`h-4 w-4 ${isSaved ? "fill-terracotta text-terracotta" : "text-ink"}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                    <div className="space-y-2">
                      <div>
                        <h3 className="font-display text-xl font-bold tracking-tight leading-snug text-ink">
                          {dest.name}
                        </h3>
                        <p className="text-xs font-medium text-ink-muted">{dest.state}</p>
                      </div>
                      <p className="text-xs leading-relaxed text-ink-muted">
                        {dest.reason}
                      </p>
                    </div>
                    <div className="space-y-2 border-t border-border-subtle pt-3.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-medium text-ink-muted">
                          Est. stay &amp; travel
                        </span>
                        <span className="font-display text-base font-bold text-ink tabular-nums">
                          From {dest.budget}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted tabular-nums">
                        <span>{dest.sampleMeta}</span>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              aria-label="Pricing estimate details"
                              className="rf-focus inline-flex items-center gap-1 font-medium underline underline-offset-2 hover:text-ink cursor-pointer"
                            >
                              <span>Estimate info</span>
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>
                            Sample stay + intercity travel estimate for 3 nights and 2
                            adults. Excludes meals, local cabs, and entry tickets.
                          </TooltipContent>
                        </Tooltip>
                      </div>
                      <div className="text-[11px] text-ink-muted">{dest.credit}</div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Trip Plan Stop Card */}
            <Card className="p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <Eyebrow>DAY 01 · MORNING</Eyebrow>
                <div className="flex items-center gap-2">
                  <Badge variant="sage">Editable</Badge>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        aria-label="Stop actions"
                      >
                        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem>Edit time window</DropdownMenuItem>
                      <DropdownMenuItem>Move to Day 02</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem destructive>Remove stop</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              <div>
                <h3 className="font-display text-lg font-bold">
                  Amber Fort &amp; Maota Lake
                </h3>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-muted tabular-nums">
                  <MapPin
                    className="h-3.5 w-3.5 text-terracotta shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {stopApproved ? "08:00 – 11:00" : "08:30 – 11:30"} · Stop #1 on Map
                  </span>
                </p>
              </div>

              <div className="rounded-md border border-border-subtle bg-muted-surface p-3 text-xs space-y-2">
                <div className="font-semibold text-ink">
                  {stopApproved
                    ? "AI Suggested Edit Applied"
                    : "AI Suggested Edit (Awaiting Approval)"}
                </div>
                <p className="text-ink-muted">
                  Shift start to 08:00 to beat midday crowds and courtyard queues.
                </p>
                {!stopApproved ? (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => setStopApproved(true)}>
                      Approve
                    </Button>
                    <Button size="sm" variant="outline">
                      Discard
                    </Button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setStopApproved(false)}
                  >
                    Reset Demo Diff
                  </Button>
                )}
              </div>
            </Card>

            {/* Sandbox Booking Card */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="info" icon={<Train className="h-3 w-3" />}>
                    Sandbox Stay · Sample
                  </Badge>
                  <Badge variant="success" icon={<CheckCircle2 className="h-3 w-3" />}>
                    CONFIRMED
                  </Badge>
                </div>
                <CardTitle className="pt-1">Haveli Courtyard Stay</CardTitle>
                <CardDescription>
                  2 Nights · Standard Double · Old City Jaipur
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex items-center gap-1.5 text-ink-muted tabular-nums">
                  <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>14 Nov – 16 Nov 2026 · 2 Adults · Sample Preview Only</span>
                </div>
              </CardContent>
              <CardFooter>
                <div>
                  <div className="text-[11px] text-ink-muted">
                    Sample Total (2N · 2 Adults)
                  </div>
                  <div className="font-display text-base font-bold text-ink tabular-nums">
                    ₹6,800
                  </div>
                </div>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  Ref: RF-SBX-8492 · Simulated ₹0 charge
                </span>
              </CardFooter>
            </Card>
          </div>
        </section>

        {/* 08 · Skeletons, Loading, Empty & Error States */}
        <section className="space-y-4">
          <div className="space-y-1">
            <Eyebrow>08 · Skeletons, Loading, Empty &amp; Error Recovery States</Eyebrow>
            <p className="text-xs text-ink-muted">
              Calm loading feedback for free-tier wake-ups, transparent fallbacks, and
              zero-data guidance.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            <DestinationCardSkeleton />
            <div className="space-y-4">
              <TripPlanStopSkeleton />
              <LoadingState
                title="Putting together your trip plan..."
                description="Finding great places, stays, and travel options that fit your budget."
                coldStartNotice
              />
            </div>
            <div className="space-y-4">
              <EmptyState
                title="No saved trip plans yet"
                description="Start with Destination-First or Budget-First planning to save your first route."
                action={<Button size="sm">Start planning</Button>}
              />
              <ErrorState
                title="Smart suggestions are busy right now"
                message="We've loaded a ready-made India trip plan instead so you can keep planning without waiting."
                fallbackNote="Saved and curated India routes are always available whenever you need them."
                onRetry={() => {}}
              />
            </div>
          </div>

          <ErrorState
            variant="inline"
            title="Demo code needed"
            message="Please enter the 6-digit code shown above to try the demo."
          />
        </section>
      </main>
    </div>
  );
}
