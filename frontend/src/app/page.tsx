"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { RoutefolioLogo } from "@/components/brand/RoutefolioLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

export default function HomePage() {
  const { user, isLoading, logout } = useAuth();

  return (
    <main className="min-h-screen bg-canvas text-ink px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <RoutefolioLogo />
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            {!isLoading && user ? (
              <button
                type="button"
                onClick={() => void logout("/login")}
                className="rounded-lg border border-border-subtle bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-muted-surface cursor-pointer"
              >
                Sign out
              </button>
            ) : (
              <Link
                href="/login"
                className="rounded-lg bg-brand px-4 py-1.5 text-xs font-semibold text-brand-fg hover:bg-brand-hover"
              >
                Sign in
              </Link>
            )}
          </div>
        </header>

        <section className="rounded-xl border border-border-subtle bg-surface p-7 sm:p-9 space-y-6">
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.10em] text-terracotta">
              CARVING ROUTES, CREATING MEMORIES
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
              Discover India. Plan your trip. Make memories.
            </h1>
            <p className="text-sm text-ink-muted max-w-2xl leading-relaxed">
              Routefolio authentication, session security, guest draft merging, consent
              preferences, and role-based access controls are ready for verification.
            </p>
          </div>

          {/* Active Session Summary */}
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
                <span className="rounded-full bg-sage px-3 py-1 text-[11px] font-semibold text-sage-fg">
                  Session Active
                </span>
              </>
            ) : (
              <>
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-ink">
                    Browsing unauthenticated
                  </div>
                  <div className="text-[11px] text-ink-muted">
                    Sign in with Google, try an isolated demo phone code, or save
                    temporary guest drafts.
                  </div>
                </div>
                <Link
                  href="/login"
                  className="rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-brand-fg hover:bg-brand-hover"
                >
                  Open Sign In
                </Link>
              </>
            )}
          </div>

          {/* Quick Verification Routes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Link
              href="/login"
              className="rounded-lg border border-border-subtle bg-canvas p-4 space-y-1 hover:border-brand transition-colors"
            >
              <div className="font-display text-base font-bold">
                Sign In & Demo Sandbox
              </div>
              <p className="text-xs text-ink-muted">
                Google OAuth 2.0 + OIDC, collapsed Demo OTP accordion, and guest entry.
              </p>
            </Link>

            <Link
              href="/plan"
              className="rounded-lg border border-border-subtle bg-canvas p-4 space-y-1 hover:border-brand transition-colors"
            >
              <div className="font-display text-base font-bold">
                Trip Planner & Guest Drafts
              </div>
              <p className="text-xs text-ink-muted">
                Create unauthenticated guest trip drafts and watch them merge on sign-in.
              </p>
            </Link>

            <Link
              href="/onboarding"
              className="rounded-lg border border-border-subtle bg-canvas p-4 space-y-1 hover:border-brand transition-colors"
            >
              <div className="font-display text-base font-bold">
                Protected Profile & Preferences
              </div>
              <p className="text-xs text-ink-muted">
                Auth-gated route for consent preferences, session rotation, and logout.
              </p>
            </Link>

            <Link
              href="/admin"
              className="rounded-lg border border-border-subtle bg-canvas p-4 space-y-1 hover:border-brand transition-colors"
            >
              <div className="font-display text-base font-bold">
                Admin RBAC Gate Check
              </div>
              <p className="text-xs text-ink-muted">
                Verifies that guests, demo accounts, and non-admin users receive 403.
              </p>
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
