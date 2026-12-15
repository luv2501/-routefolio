import Link from "next/link";
import { RoutefolioLogo } from "@/components/brand/RoutefolioLogo";

export function SiteFooter() {
  return (
    <footer className="border-t border-border-subtle bg-surface">
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 sm:py-12">
        <div className="grid grid-cols-1 gap-8 text-xs sm:grid-cols-2 lg:grid-cols-12">
          {/* Column 1: Brand Identity & Sandbox Disclosure */}
          <div className="space-y-2.5 min-w-0 sm:col-span-2 lg:col-span-5">
            <Link
              href="/"
              className="rf-focus inline-flex rounded-md hover:opacity-90 transition-opacity"
            >
              <RoutefolioLogo
                markClassName="h-6 w-6"
                wordmarkClassName="font-display text-lg font-bold tracking-tight"
              />
            </Link>
            <p className="font-medium text-ink-muted">
              Carving routes, creating memories.
            </p>
            <p className="max-w-xs text-[11px] leading-relaxed text-ink-muted">
              Sandbox preview environment. Stay and travel estimates are a guide only;
              test bookings carry no real charges.
            </p>
          </div>

          {/* Column 2: Explore */}
          <div className="space-y-3 min-w-0 lg:col-span-2">
            <h2 className="text-[13px] font-semibold tracking-tight text-ink">Explore</h2>
            <ul className="space-y-2 text-ink-muted">
              <li>
                <Link
                  href="/destinations"
                  className="rf-focus inline-block rounded hover:text-ink transition-colors"
                >
                  Destinations
                </Link>
              </li>
              <li>
                <Link
                  href="/plan"
                  className="rf-focus inline-block rounded hover:text-ink transition-colors"
                >
                  AI Planner
                </Link>
              </li>
              <li>
                <Link
                  href="/discover"
                  className="rf-focus inline-block rounded hover:text-ink transition-colors"
                >
                  Stays &amp; Transport
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Your Trips */}
          <div className="space-y-3 min-w-0 lg:col-span-2">
            <h2 className="text-[13px] font-semibold tracking-tight text-ink">
              Your Trips
            </h2>
            <ul className="space-y-2 text-ink-muted">
              <li>
                <Link
                  href="/trips"
                  className="rf-focus inline-block rounded hover:text-ink transition-colors"
                >
                  My Trips
                </Link>
              </li>
              <li>
                <Link
                  href="/bookings"
                  className="rf-focus inline-block rounded hover:text-ink transition-colors"
                >
                  My Bookings
                </Link>
              </li>
              <li>
                <Link
                  href="/saved"
                  className="rf-focus inline-block rounded hover:text-ink transition-colors"
                >
                  Saved Places
                </Link>
              </li>
              <li>
                <Link
                  href="/onboarding"
                  className="rf-focus inline-block rounded hover:text-ink transition-colors"
                >
                  Preferences
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Transparency & Legal */}
          <div className="space-y-3 min-w-0 lg:col-span-3">
            <h2 className="text-[13px] font-semibold tracking-tight text-ink">
              Transparency &amp; Legal
            </h2>
            <ul className="space-y-2 text-ink-muted">
              <li>
                <Link
                  href="/how-it-works"
                  className="rf-focus inline-block rounded hover:text-ink transition-colors"
                >
                  How It Works
                </Link>
              </li>
              <li>
                <Link
                  href="/legal/privacy"
                  className="rf-focus inline-block rounded hover:text-ink transition-colors"
                >
                  Privacy &amp; Consent
                </Link>
              </li>
              <li>
                <Link
                  href="/legal/terms"
                  className="rf-focus inline-block rounded hover:text-ink transition-colors"
                >
                  Sandbox Terms
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2.5 border-t border-border-subtle pt-6 text-[11px] text-ink-muted lg:flex-row lg:items-center">
          <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
            <span className="font-medium text-ink-muted">© 2026 Routefolio.</span>
            <span aria-hidden="true" className="hidden sm:inline text-border-strong">
              ·
            </span>
            <span>
              Interactive maps via MapLibre &amp; OpenFreeMap (OpenStreetMap). External
              directions link to Google Maps.
            </span>
          </div>
          <Link
            href="/legal/photo-credits"
            className="rf-focus shrink-0 rounded underline underline-offset-2 hover:text-ink transition-colors"
          >
            Credits &amp; Licenses
          </Link>
        </div>
      </div>
    </footer>
  );
}
