"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { SiteShell } from "@/components/layout/SiteShell";
import { Badge, LoadingState } from "@/components/ui";
import { bffFetch } from "@/lib/api-client";
import { type GuestDraft, formatInrFromPaise, readApiError } from "@/lib/auth/types";
import { fetchDestinations } from "@/lib/destinations-api";
import {
  PLANNER_DESTINATION_OPTIONS,
  resolvePlannerDestinationSlug,
} from "@/lib/featured-destinations";
import { ISO_DATE_RE, addDaysIso, useTodayIso } from "@/lib/planner-dates";

function parseBudgetPaise(rawBudget: string | null, fallbackSlug: string): number {
  const numeric = Number(String(rawBudget ?? "").replace(/[^\d]/g, ""));
  if (Number.isFinite(numeric) && numeric >= 2000 && numeric <= 500000) {
    return numeric * 100;
  }
  const match = PLANNER_DESTINATION_OPTIONS.find((d) => d.slug === fallbackSlug);
  return match ? match.estBudgetPaise : 1450000;
}

function PlanWorkspaceContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();

  const urlMode =
    searchParams.get("mode") === "budget" ? "BUDGET_FIRST" : "DESTINATION_FIRST";
  const hasIncomingPlan =
    searchParams.has("mode") ||
    searchParams.has("destination") ||
    searchParams.has("budget") ||
    searchParams.has("origin");

  const todayIso = useTodayIso();
  const defaultStart = todayIso ? addDaysIso(todayIso, 14) : "";
  const defaultEnd = todayIso ? addDaysIso(todayIso, 17) : "";

  const initialDestSlug = searchParams.get("destination")
    ? resolvePlannerDestinationSlug(searchParams.get("destination"))
    : "munnar";
  const initialOrigin = searchParams.get("origin")?.trim() || "";
  const initialStartParam = searchParams.get("start") ?? "";
  const initialEndParam = searchParams.get("end") ?? "";
  const hasValidStartParam = ISO_DATE_RE.test(initialStartParam);
  const hasValidEndParam = ISO_DATE_RE.test(initialEndParam);
  const parsedTravelers = Number(searchParams.get("travelers"));
  const initialTravelers =
    Number.isInteger(parsedTravelers) && parsedTravelers >= 1 && parsedTravelers <= 12
      ? parsedTravelers
      : 2;

  const [drafts, setDrafts] = useState<GuestDraft[]>([]);
  const [guestReady, setGuestReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [planningMode, setPlanningMode] = useState<"DESTINATION_FIRST" | "BUDGET_FIRST">(
    urlMode
  );
  const [destinationSlug, setDestinationSlug] = useState(initialDestSlug);
  const [originCity, setOriginCity] = useState(initialOrigin);
  const [customStartDate, setCustomStartDate] = useState<string | null>(
    hasValidStartParam ? initialStartParam : null
  );
  const [customEndDate, setCustomEndDate] = useState<string | null>(
    hasValidEndParam ? initialEndParam : null
  );
  const startDate = customStartDate ?? defaultStart;
  const endDate = customEndDate ?? defaultEnd;
  const [travelersCount, setTravelersCount] = useState(initialTravelers);
  const [estStayTravelPaise, setEstStayTravelPaise] = useState(() =>
    parseBudgetPaise(searchParams.get("budget"), initialDestSlug)
  );

  const hasBudgetParam = searchParams.has("budget");
  const [catalogOptions, setCatalogOptions] = useState<
    Array<{ slug: string; label: string; estBudgetPaise: number }>
  >([...PLANNER_DESTINATION_OPTIONS]);

  const destinationOptions = catalogOptions.some((d) => d.slug === destinationSlug)
    ? catalogOptions
    : [
        { slug: destinationSlug, label: destinationSlug, estBudgetPaise: 1450000 },
        ...catalogOptions,
      ];

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadCatalogOptions() {
      try {
        const res = await fetchDestinations(
          { page: 1, pageSize: 100, sort: "name_asc" },
          controller.signal
        );
        if (!active || res.items.length === 0) return;

        const mapped = res.items.map((item) => ({
          slug: item.slug,
          label: `${item.name}, ${item.state}`,
          estBudgetPaise: item.budgetMidPaise,
        }));
        setCatalogOptions(mapped);

        if (!hasBudgetParam) {
          const matched = mapped.find((opt) => opt.slug === initialDestSlug);
          if (matched) setEstStayTravelPaise(matched.estBudgetPaise);
        }
      } catch {
        // Fallback to featured options silently
      }
    }

    void loadCatalogOptions();
    return () => {
      active = false;
      controller.abort();
    };
  }, [hasBudgetParam, initialDestSlug]);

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
    if (originCity.trim().length < 2) {
      setError("Enter a departure city in India before saving a trip draft.");
      return;
    }
    if (
      !startDate ||
      !endDate ||
      (todayIso && startDate < todayIso) ||
      endDate <= startDate
    ) {
      setError("Choose valid future departure and return dates.");
      return;
    }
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
          planningMode,
          estStayTravelPaise,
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
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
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

        {hasIncomingPlan ? (
          <div className="rounded-lg border border-border-subtle bg-muted-surface px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <span className="font-semibold text-ink">
                {planningMode === "BUDGET_FIRST"
                  ? `Budget-first search · Stay & travel budget ${formatInrFromPaise(estStayTravelPaise)}`
                  : `Destination-first brief · ${destinationOptions.find((d) => d.slug === destinationSlug)?.label ?? destinationSlug}`}
              </span>
              <p className="text-[11px] text-ink-muted tabular-nums">
                {originCity ? `From ${originCity} · ` : ""}
                {startDate && endDate
                  ? `${startDate} to ${endDate}`
                  : "Upcoming dates"} · {travelersCount} traveler
                {travelersCount === 1 ? "" : "s"}
              </p>
            </div>
            <Badge variant="sage">
              {planningMode === "BUDGET_FIRST" ? "Budget-First" : "Destination-First"}
            </Badge>
          </div>
        ) : null}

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
                onChange={(e) => {
                  const nextSlug = e.target.value;
                  setDestinationSlug(nextSlug);
                  if (planningMode === "DESTINATION_FIRST") {
                    const match = destinationOptions.find((d) => d.slug === nextSlug);
                    if (match) setEstStayTravelPaise(match.estBudgetPaise);
                  }
                }}
                className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs text-ink"
              >
                {destinationOptions.map((option) => (
                  <option key={option.slug} value={option.slug}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-ink-muted">Planning mode</span>
              <select
                value={planningMode}
                onChange={(e) =>
                  setPlanningMode(
                    e.target.value === "BUDGET_FIRST"
                      ? "BUDGET_FIRST"
                      : "DESTINATION_FIRST"
                  )
                }
                className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs text-ink"
              >
                <option value="DESTINATION_FIRST">By destination</option>
                <option value="BUDGET_FIRST">By budget</option>
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-ink-muted">Origin city</span>
              <input
                type="text"
                value={originCity}
                onChange={(e) => setOriginCity(e.target.value)}
                placeholder="e.g. Kochi, Bengaluru"
                className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-muted/70"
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
                min={todayIso || undefined}
                onChange={(e) => {
                  const nextStart = e.target.value;
                  setCustomStartDate(nextStart);
                  if (nextStart && (!endDate || endDate <= nextStart)) {
                    setCustomEndDate(addDaysIso(nextStart, 3));
                  }
                }}
                className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs text-ink tabular-nums"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-semibold text-ink-muted">End date</span>
              <input
                type="date"
                value={endDate}
                min={startDate ? addDaysIso(startDate, 1) : todayIso || undefined}
                onChange={(e) => setCustomEndDate(e.target.value)}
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
          <h2 className="font-display text-lg font-bold">Post-Sign-In Workspace Ready</h2>
          <p className="text-xs text-ink-muted leading-relaxed">
            Detailed itinerary editing and AI discovery suggestions are rolling out next.
            Your session persists cleanly across reloads—you can update consent
            preferences on{" "}
            <Link href="/onboarding" className="underline text-brand font-semibold">
              /onboarding
            </Link>
            , or verify administrator access controls on{" "}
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
  );
}

export default function PlanWorkspacePage() {
  return (
    <SiteShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
            <LoadingState title="Loading trip planner workspace..." />
          </div>
        }
      >
        <PlanWorkspaceContent />
      </Suspense>
    </SiteShell>
  );
}
