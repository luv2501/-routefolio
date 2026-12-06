"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { RoutefolioLogo } from "@/components/brand/RoutefolioLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import type { UserRole } from "@/lib/auth/types";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  disallowDemo?: boolean;
}

export function ProtectedRoute({
  children,
  allowedRoles,
  disallowDemo = false,
}: ProtectedRouteProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, error, refreshAuth, logout } = useAuth();

  useEffect(() => {
    if (!isLoading && !user && !error) {
      const returnTo = encodeURIComponent(pathname || "/plan");
      router.replace(`/login?returnTo=${returnTo}`);
    }
  }, [isLoading, user, error, pathname, router]);

  if (isLoading) {
    return (
      <main className="min-h-screen bg-canvas text-ink px-4 py-8 sm:px-8">
        <div className="mx-auto max-w-4xl space-y-6">
          <div className="flex items-center justify-between">
            <RoutefolioLogo />
            <div className="h-8 w-28 animate-pulse rounded-lg bg-muted-surface" />
          </div>
          <div className="rounded-xl border border-border-subtle bg-surface p-8 space-y-4">
            <div className="h-4 w-36 animate-pulse rounded bg-muted-surface" />
            <div className="h-8 w-64 animate-pulse rounded bg-muted-surface" />
            <div className="h-24 w-full animate-pulse rounded-lg bg-muted-surface" />
          </div>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl border border-border-subtle bg-surface p-7 space-y-4">
          <RoutefolioLogo />
          <div className="rounded-lg border border-danger/30 bg-danger-bg px-4 py-3 text-sm text-danger">
            {error}
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void refreshAuth()}
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-brand-fg hover:bg-brand-hover cursor-pointer"
            >
              Retry check
            </button>
            <Link
              href={`/login?returnTo=${encodeURIComponent(pathname || "/plan")}`}
              className="rounded-lg border border-border-subtle bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-muted-surface"
            >
              Go to Sign In
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
        <p className="text-sm text-ink-muted">Redirecting to sign in...</p>
      </main>
    );
  }

  const demoBlocked = disallowDemo && (user.isDemo || user.role === "DEMO_USER");
  const roleBlocked = allowedRoles && !allowedRoles.includes(user.role);

  if (demoBlocked || roleBlocked) {
    return (
      <main className="min-h-screen bg-canvas text-ink px-4 py-8 sm:px-8">
        <div className="mx-auto max-w-2xl space-y-6">
          <header className="flex items-center justify-between">
            <Link href="/" className="hover:opacity-90">
              <RoutefolioLogo />
            </Link>
            <ThemeToggle />
          </header>

          <section className="rounded-xl border border-border-subtle bg-surface p-7 sm:p-8 space-y-4">
            <span className="inline-flex items-center rounded-full bg-danger-bg px-3 py-1 text-xs font-semibold text-danger">
              403 · Access Restricted
            </span>
            <h1 className="font-display text-2xl font-bold tracking-tight">
              You do not have permission to open this workspace.
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed">
              {demoBlocked
                ? "You are currently signed in with an isolated Demo account. Sign in with an authorized Google account to access this route."
                : `Your current role (${user.role}) is restricted from accessing ${pathname}.`}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/plan"
                className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-brand-fg hover:bg-brand-hover"
              >
                Back to Workspace
              </Link>
              <button
                type="button"
                onClick={() =>
                  void logout(
                    `/login?returnTo=${encodeURIComponent(pathname || "/plan")}`
                  )
                }
                className="rounded-lg border border-border-subtle bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-muted-surface cursor-pointer"
              >
                Switch account
              </button>
            </div>
          </section>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
