"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { RoutefolioLogo } from "@/components/brand/RoutefolioLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { bffFetch } from "@/lib/api-client";
import { type GuestDraft, formatInrFromPaise, readApiError } from "@/lib/auth/types";

export default function PlanWorkspacePage() {
  const { user, isLoading: authLoading, logout } = useAuth();
  const [drafts, setDrafts] = useState<GuestDraft[]>([]);
  const [guestReady, setGuestReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [destinationSlug, setDestinationSlug] = useState("munnar");
  const [originCity, setOriginCity] = useState("Kochi");
  const [startDate, setStartDate] = useState("2026-11-10");
  const [endDate, setEndDate] = useState("2026-11-13");
  const [travelersCount, setTravelersCount] = useState(2);

  async function refreshGuestDrafts() {
    try {
      const res = await bffFetch("/auth/guest/drafts", { method: "GET" });
      if (!res.ok) return;
      const data = (await res.json()) as { drafts?: GuestDraft[] };
      if (Array.isArray(data.drafts)) {
        setDrafts(data.drafts);
      }
    } catch {
      // Ignore draft load errors
    }
  }

  useEffect(() => {
    let active = true;
    async function loadDrafts() {
      try {
        const res = await bffFetch("/auth/guest/drafts", { method: "GET" });
        if (!res.ok || !active) return;
        const data = (await res.json()) as { drafts?: GuestDraft[] };
        if (active && Array.isArray(data.drafts)) {
          setDrafts(data.drafts);
        }
      } catch {
        // Ignore draft load errors
      }
    }
    void loadDrafts();
    return () => {
      active = false;
    };
  }, [user]);

  async function handleStartGuestSession() {
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      const res = await bffFetch("/auth/guest", { method: "POST" });
      if (!res.ok) {
        const err = await readApiError(res, "Could not issue guest draft cookie.");
        setError(err.message);
        return;
      }
      setGuestReady(true);
      setFeedback(
        "Signed guest draft cookie active. Save a draft below, then sign in to watch it merge."
      );
      await refreshGuestDrafts();
    } catch {
      setError("Network error while initializing guest session.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveGuestDraft(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setBusy(true);
    try {
      // Ensure guest cookie exists first
      const ensureRes = await bffFetch("/auth/guest", { method: "POST" });
      if (!ensureRes.ok) {
        const err = await readApiError(ensureRes, "Could not start guest session.");
        setError(err.message);
        return;
      }
      setGuestReady(true);

      const res = await bffFetch("/auth/guest/drafts", {
        method: "POST",
        body: JSON.stringify({
          destinationSlug,
          originCity,
          startDate,
          endDate,
          travelersCount,
          planningMode: "DESTINATION_FIRST",
          estStayTravelPaise: 1450000,
        }),
      });
      if (!res.ok) {
        const err = await readApiError(res, "Could not create guest trip draft.");
        setError(err.message);
        return;
      }
      setFeedback(
        "Guest trip draft saved under your anonymous HttpOnly cookie. Sign in to claim it into your account."
      );
      await refreshGuestDrafts();
    } catch {
      setError("Network error while creating guest draft.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-canvas text-ink px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <Link href="/" className="hover:opacity-90">
              <RoutefolioLogo />
            </Link>
            <nav className="flex items-center gap-3 text-xs font-medium text-ink-muted">
              <Link href="/onboarding" className="hover:text-ink">
                Profile & Preferences
              </Link>
              <Link href="/admin" className="hover:text-ink">
                Admin Check
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            {!authLoading && user ? (
              <button
                type="button"
                onClick={() => void logout("/login?returnTo=/plan")}
                className="rounded-lg border border-border-subtle bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-muted-surface cursor-pointer"
              >
                Sign out
              </button>
            ) : (
              <Link
                href="/login?returnTo=/plan"
                className="rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-brand-fg hover:bg-brand-hover"
              >
                Sign in
              </Link>
            )}
          </div>
        </header>

        <section className="rounded-xl border border-border-subtle bg-surface p-6 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-[0.10em] text-terracotta">
                TRIP PLANNER · SESSION & DRAFT VERIFICATION
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight">
                {user
                  ? `${user.displayName}'s Isolated Trip Workspace`
                  : "Guest Trip Planning Workspace"}
              </h1>
              <p className="text-xs text-ink-muted leading-relaxed">
                {user
                  ? `Authenticated as ${user.role}${
                      user.isDemo ? " (Demo Only)" : ""
                    }. Any unowned guest drafts bound to your browser before sign-in were automatically claimed.`
                  : "You are exploring as a guest. Create a temporary trip draft and sign in to verify atomic draft ownership transfer."}
              </p>
            </div>

            {user ? (
              <span className="rounded-full bg-sage px-3 py-1 text-xs font-semibold text-sage-fg">
                Actor ID: {user.id.slice(0, 8)}...
              </span>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStartGuestSession()}
                className="rounded-lg border border-border-subtle bg-muted-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface cursor-pointer"
              >
                {guestReady ? "Guest Cookie Active" : "Init Guest Cookie"}
              </button>
            )}
          </div>

          {feedback ? (
            <div className="rounded-lg border border-success/30 bg-success-bg px-3.5 py-2.5 text-xs font-medium text-success">
              {feedback}
            </div>
          ) : null}

          {error ? (
            <div className="rounded-lg border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger">
              {error}
            </div>
          ) : null}
        </section>

        {/* Guest Draft Creator (primarily for verifying unauthenticated draft -> merge on sign-in) */}
        {!user ? (
          <section className="rounded-xl border border-border-subtle bg-surface p-6 sm:p-7 space-y-4">
            <h2 className="font-display text-lg font-bold">
              Create Temporary Guest Trip Draft
            </h2>
            <form
              onSubmit={(e) => void handleSaveGuestDraft(e)}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
            >
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-ink-muted">Destination</span>
                <select
                  value={destinationSlug}
                  onChange={(e) => setDestinationSlug(e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs text-ink"
                >
                  <option value="munnar">Munnar, Kerala</option>
                  <option value="jaipur">Jaipur, Rajasthan</option>
                  <option value="udaipur">Udaipur, Rajasthan</option>
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold text-ink-muted">Origin city</span>
                <input
                  type="text"
                  value={originCity}
                  onChange={(e) => setOriginCity(e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs text-ink"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold text-ink-muted">Travelers</span>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={travelersCount}
                  onChange={(e) => setTravelersCount(Number(e.target.value) || 1)}
                  className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs text-ink tabular-nums"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold text-ink-muted">Start date</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs text-ink tabular-nums"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold text-ink-muted">End date</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs text-ink tabular-nums"
                />
              </label>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-brand-fg hover:bg-brand-hover cursor-pointer disabled:opacity-60"
                >
                  {busy ? "Saving draft..." : "Save Guest Draft"}
                </button>
              </div>
            </form>

            <div className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink-muted">
                  Active browser guest drafts ({drafts.length})
                </span>
                {drafts.length > 0 ? (
                  <Link
                    href="/login?returnTo=/plan"
                    className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-brand-fg hover:bg-brand-hover"
                  >
                    Sign in to claim {drafts.length} draft
                    {drafts.length === 1 ? "" : "s"}
                  </Link>
                ) : null}
              </div>

              {drafts.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  No temporary drafts saved yet in this browser session.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {drafts.map((draft) => (
                    <div
                      key={draft.id}
                      className="rounded-lg border border-border-subtle bg-muted-surface p-3.5 text-xs space-y-1"
                    >
                      <div className="font-semibold text-ink">
                        {draft.destination.name}, {draft.destination.state}
                      </div>
                      <div className="text-ink-muted tabular-nums">
                        From {draft.originCity} · {draft.nights} nights ·{" "}
                        {draft.travelersCount} travelers · Est.{" "}
                        {formatInrFromPaise(draft.estStayTravelPaise)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        ) : (
          <section className="rounded-xl border border-border-subtle bg-surface p-6 sm:p-7 space-y-3">
            <h2 className="font-display text-lg font-bold">
              Post-Sign-In Workspace Ready
            </h2>
            <p className="text-xs text-ink-muted leading-relaxed">
              Full itinerary generation and AI discovery arrive in Milestone 3. For
              Milestone 2 verification, you can confirm session persistence across page
              reloads, update consent preferences on{" "}
              <Link href="/onboarding" className="underline text-brand font-semibold">
                /onboarding
              </Link>
              , and confirm RBAC blocks on{" "}
              <Link href="/admin" className="underline text-brand font-semibold">
                /admin
              </Link>
              .
            </p>
            <div className="text-xs text-ink-muted">
              Unclaimed guest drafts remaining on cookie: {drafts.length} (expected{" "}
              <span className="font-semibold text-ink">0</span> once merged into an
              authenticated account).
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
