"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { SiteShell } from "@/components/layout/SiteShell";
import { Badge, Card, Eyebrow, buttonClasses } from "@/components/ui";

export default function HomePage() {
  const { user, isLoading } = useAuth();
  const isDev = process.env.NODE_ENV !== "production";

  return (
    <SiteShell>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 space-y-8">
        <section className="rounded-xl border border-border-subtle bg-surface p-6 sm:p-9 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Eyebrow>ROUTEFOLIO · INDIA TRAVEL SANDBOX</Eyebrow>
            <Badge variant="sage">Curated Directory Launching Soon</Badge>
          </div>

          <div className="space-y-2 max-w-2xl">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-hero-heading">
              Routefolio. — Carving routes, creating memories.
            </h1>
            <p className="text-sm leading-relaxed text-ink-muted">
              Explore regional travel across India with transparent INR stay-and-travel
              estimates, customizable trip drafts, and open-licensed maps in a strict ₹0
              sandbox environment.
            </p>
          </div>

          {/* Auth-Aware Status Strip */}
          <div className="rounded-lg border border-border-subtle bg-muted-surface p-4 flex flex-wrap items-center justify-between gap-3">
            {isLoading ? (
              <span className="text-xs text-ink-muted">Checking active session...</span>
            ) : user ? (
              <>
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-ink">
                    Signed in as {user.displayName}
                  </div>
                  <div className="text-[11px] text-ink-muted">
                    Role: <span className="font-semibold">{user.role}</span> · Mode:{" "}
                    {user.isDemo ? "Isolated Demo Profile" : "Verified Google Account"}
                  </div>
                </div>
                <Badge variant="success">My Trips &amp; Account Menu Active</Badge>
              </>
            ) : (
              <>
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-ink">Viewing as Guest</div>
                  <div className="text-[11px] text-ink-muted">
                    Sign in via Google or Demo OTP to verify authenticated navbar controls
                    and My Trips visibility.
                  </div>
                </div>
                <Link
                  href="/login"
                  className={buttonClasses({ variant: "primary", size: "sm" })}
                >
                  Open Standalone /login
                </Link>
              </>
            )}
          </div>

          {/* Quick Shell Route Verification Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <Link
              href="/destinations"
              className="rf-focus rounded-lg border border-border-subtle bg-canvas p-4 space-y-1 hover:border-border-strong transition-colors"
            >
              <div className="font-display text-base font-bold">Destinations</div>
              <p className="text-xs text-ink-muted">
                Browse regional Indian destinations, best seasons, and sample stay
                budgets.
              </p>
            </Link>

            <Link
              href="/plan"
              className="rf-focus rounded-lg border border-border-subtle bg-canvas p-4 space-y-1 hover:border-border-strong transition-colors"
            >
              <div className="font-display text-base font-bold">
                AI Planner &amp; Drafts
              </div>
              <p className="text-xs text-ink-muted">
                Create guest trip drafts and carry them into your signed-in account.
              </p>
            </Link>

            <Link
              href="/onboarding"
              className="rf-focus rounded-lg border border-border-subtle bg-canvas p-4 space-y-1 hover:border-border-strong transition-colors"
            >
              <div className="font-display text-base font-bold">
                Profile &amp; Preferences
              </div>
              <p className="text-xs text-ink-muted">
                Protected consent preferences, session rotation &amp; logout.
              </p>
            </Link>

            <Link
              href="/how-it-works"
              className="rf-focus rounded-lg border border-border-subtle bg-canvas p-4 space-y-1 hover:border-border-strong transition-colors"
            >
              <div className="font-display text-base font-bold">How It Works</div>
              <p className="text-xs text-ink-muted">
                Transparency overview linked cleanly from the 4-column footer.
              </p>
            </Link>

            <Link
              href="/login"
              className="rf-focus rounded-lg border border-border-subtle bg-canvas p-4 space-y-1 hover:border-border-strong transition-colors"
            >
              <div className="font-display text-base font-bold">Standalone /login</div>
              <p className="text-xs text-ink-muted">
                Preserves the approved split-screen card layout without site chrome.
              </p>
            </Link>

            {isDev ? (
              <Link
                href="/dev/design-system"
                className="rf-focus rounded-lg border border-border-subtle bg-canvas p-4 space-y-1 hover:border-border-strong transition-colors"
              >
                <div className="font-display text-base font-bold">
                  UI Component Kit (Dev)
                </div>
                <p className="text-xs text-ink-muted">
                  Review buttons, inputs, cards, badges, dialogs, and skeletons.
                </p>
              </Link>
            ) : null}
          </div>
        </section>

        <Card variant="muted" className="p-4 text-xs text-ink-muted">
          Note: Full curated Indian destination cards, interactive discovery filters, and
          editorial storytelling are rolling out next. Sample pricing reflects ₹0 sandbox
          estimates only.
        </Card>
      </div>
    </SiteShell>
  );
}
