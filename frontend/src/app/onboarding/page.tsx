"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { RoutefolioLogo } from "@/components/brand/RoutefolioLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { bffFetch } from "@/lib/api-client";
import { type TravelPreferences, readApiError } from "@/lib/auth/types";

const INTEREST_OPTIONS = [
  "Heritage",
  "Mountains",
  "Backwaters",
  "Food",
  "Wildlife",
  "Beaches",
] as const;

function OnboardingContent() {
  const { user, session, rotateSession, logout, deleteAccount } = useAuth();
  const [prefs, setPrefs] = useState<TravelPreferences | null>(null);
  const [prefsLoading, setPrefsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadPreferences() {
      try {
        const res = await bffFetch("/preferences", { method: "GET" });
        if (!active) return;
        if (!res.ok) {
          const err = await readApiError(res, "Could not load preferences.");
          setErrorMessage(err.message);
          return;
        }
        const data = (await res.json()) as { preferences: TravelPreferences };
        setPrefs(data.preferences);
      } catch {
        if (active) setErrorMessage("Network error while loading preferences.");
      } finally {
        if (active) setPrefsLoading(false);
      }
    }
    void loadPreferences();
    return () => {
      active = false;
    };
  }, []);

  async function handleSavePreferences(e: React.FormEvent) {
    e.preventDefault();
    if (!prefs) return;
    setSaving(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const res = await bffFetch("/preferences", {
        method: "PUT",
        body: JSON.stringify({
          optInConsent: prefs.optInConsent,
          stayTier: prefs.stayTier,
          transportMode: prefs.transportMode,
          pace: prefs.pace,
          interests: prefs.interests,
        }),
      });
      if (!res.ok) {
        const err = await readApiError(res, "Could not update preferences.");
        setErrorMessage(err.message);
        return;
      }
      const data = (await res.json()) as { preferences: TravelPreferences };
      setPrefs(data.preferences);
      setStatusMessage(
        `Preferences saved (version v${data.preferences.version}, cache isolated per actor).`
      );
    } catch {
      setErrorMessage("Network error while saving preferences.");
    } finally {
      setSaving(false);
    }
  }

  async function handleWipePreferences() {
    setSaving(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const res = await bffFetch("/preferences", { method: "DELETE" });
      if (!res.ok) {
        const err = await readApiError(res, "Could not wipe preferences.");
        setErrorMessage(err.message);
        return;
      }
      const data = (await res.json()) as { preferences: TravelPreferences };
      setPrefs(data.preferences);
      setStatusMessage(
        "Personalization consent withdrawn and saved preferences cleared."
      );
    } catch {
      setErrorMessage("Network error while clearing preferences.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRotate() {
    setStatusMessage(null);
    setErrorMessage(null);
    const result = await rotateSession();
    if (!result.ok) {
      setErrorMessage(result.error || "Session rotation failed.");
      return;
    }
    setStatusMessage("Session cookie rotated atomically with a fresh opaque token.");
  }

  async function handleDeleteAccount() {
    setStatusMessage(null);
    setErrorMessage(null);
    const result = await deleteAccount();
    if (!result.ok) {
      setErrorMessage(result.error || "Could not delete account.");
    }
  }

  function toggleInterest(tag: string) {
    if (!prefs) return;
    const exists = prefs.interests.includes(tag);
    const next = exists
      ? prefs.interests.filter((item) => item !== tag)
      : [...prefs.interests, tag].slice(0, 10);
    setPrefs({ ...prefs, interests: next });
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
              <Link href="/plan" className="hover:text-ink">
                Plan
              </Link>
              <Link href="/admin" className="hover:text-ink">
                Admin Check
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => void logout("/login")}
              className="rounded-lg border border-border-subtle bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-muted-surface cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </header>

        {/* Verified Session Details */}
        <section className="rounded-xl border border-border-subtle bg-surface p-6 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-[0.10em] text-terracotta">
                PROTECTED ROUTE · ACTIVE ACTOR
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight">
                Welcome, {user?.displayName}
              </h1>
              <p className="text-xs text-ink-muted">
                Actor ID: <span className="font-mono">{user?.id}</span> · Role:{" "}
                <span className="font-semibold text-ink">{user?.role}</span>
                {user?.email ? ` · Email: ${user.email}` : " · Demo Sandbox Identity"}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {user?.isDemo ? (
                <span className="rounded-full bg-sage px-3 py-1 text-xs font-semibold text-sage-fg">
                  Demo Only (Isolated)
                </span>
              ) : (
                <span className="rounded-full bg-success-bg px-3 py-1 text-xs font-semibold text-success">
                  Verified Google OIDC
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-subtle bg-muted-surface px-4 py-3 text-xs">
            <div className="text-ink-muted">
              Session ID: <span className="font-mono text-ink">{session?.id}</span> ·
              Expires:{" "}
              <span className="text-ink tabular-nums">
                {session?.expiresAt
                  ? new Date(session.expiresAt).toLocaleString()
                  : "Active"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleRotate()}
              className="rounded-lg border border-border-subtle bg-surface px-3 py-1.5 font-semibold text-ink hover:bg-canvas cursor-pointer"
            >
              Rotate Session
            </button>
          </div>

          {statusMessage ? (
            <div className="rounded-lg border border-success/30 bg-success-bg px-3.5 py-2.5 text-xs font-medium text-success">
              {statusMessage}
            </div>
          ) : null}

          {errorMessage ? (
            <div className="rounded-lg border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger">
              {errorMessage}
            </div>
          ) : null}
        </section>

        {/* Consent-Based Travel Preferences */}
        <section className="rounded-xl border border-border-subtle bg-surface p-6 sm:p-7 space-y-5">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold">
              Consent-Based Travel Preferences
            </h2>
            <p className="text-xs text-ink-muted leading-relaxed">
              Personalization data is stored only when opt-in consent is enabled and is
              strictly partitioned per actor ID and preference version.
            </p>
          </div>

          {prefsLoading || !prefs ? (
            <div className="h-28 animate-pulse rounded-lg bg-muted-surface" />
          ) : (
            <form onSubmit={(e) => void handleSavePreferences(e)} className="space-y-4">
              <label className="flex items-start gap-3 rounded-lg border border-border-subtle bg-muted-surface p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.optInConsent}
                  onChange={(e) => setPrefs({ ...prefs, optInConsent: e.target.checked })}
                  className="mt-0.5 h-4 w-4 accent-brand"
                />
                <span className="space-y-0.5 text-xs">
                  <span className="block font-semibold text-ink">
                    Enable opt-in travel personalization (version v{prefs.version})
                  </span>
                  <span className="block text-ink-muted">
                    When disabled, default non-personalized travel planning is used.
                  </span>
                </span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-ink-muted">Stay tier</span>
                  <select
                    value={prefs.stayTier}
                    onChange={(e) =>
                      setPrefs({
                        ...prefs,
                        stayTier: e.target.value as TravelPreferences["stayTier"],
                      })
                    }
                    className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs text-ink"
                  >
                    <option value="BUDGET">Budget</option>
                    <option value="BALANCED">Balanced</option>
                    <option value="COMFORT">Comfort</option>
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-ink-muted">Transport mode</span>
                  <select
                    value={prefs.transportMode}
                    onChange={(e) =>
                      setPrefs({
                        ...prefs,
                        transportMode: e.target
                          .value as TravelPreferences["transportMode"],
                      })
                    }
                    className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs text-ink"
                  >
                    <option value="ANY">Any</option>
                    <option value="TRAIN">Train</option>
                    <option value="FLIGHT">Flight</option>
                    <option value="BUS">Bus</option>
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-ink-muted">Trip pace</span>
                  <select
                    value={prefs.pace}
                    onChange={(e) =>
                      setPrefs({
                        ...prefs,
                        pace: e.target.value as TravelPreferences["pace"],
                      })
                    }
                    className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-xs text-ink"
                  >
                    <option value="RELAXED">Relaxed</option>
                    <option value="BALANCED">Balanced</option>
                    <option value="FAST">Fast</option>
                  </select>
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-ink-muted">
                  Travel interests
                </span>
                <div className="flex flex-wrap gap-2">
                  {INTEREST_OPTIONS.map((tag) => {
                    const selected = prefs.interests.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleInterest(tag)}
                        className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                          selected
                            ? "bg-sage border-brand/40 text-sage-fg"
                            : "bg-surface border-border-subtle text-ink-muted hover:text-ink"
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-brand-fg hover:bg-brand-hover cursor-pointer disabled:opacity-60"
                  >
                    {saving ? "Saving..." : "Save Preferences"}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleWipePreferences()}
                    className="rounded-lg border border-border-subtle bg-surface px-4 py-2 text-xs font-medium text-ink hover:bg-muted-surface cursor-pointer disabled:opacity-60"
                  >
                    Withdraw Consent & Clear
                  </button>
                </div>

                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="text-xs font-medium text-danger underline cursor-pointer"
                  >
                    Delete account & data
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDeleteAccount()}
                      className="rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg border border-border-subtle px-3 py-1.5 text-xs font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}

export default function OnboardingPage() {
  return (
    <ProtectedRoute allowedRoles={["USER", "ADMIN", "DEMO_USER"]}>
      <OnboardingContent />
    </ProtectedRoute>
  );
}
