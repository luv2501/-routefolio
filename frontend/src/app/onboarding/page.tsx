"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Compass, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { SiteShell } from "@/components/layout/SiteShell";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  ErrorState,
  Eyebrow,
  Field,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  buttonClasses,
} from "@/components/ui";
import { bffFetch } from "@/lib/api-client";
import { type TravelPreferences, readApiError } from "@/lib/auth/types";
import { cn } from "@/lib/utils";

const STAY_TIER_OPTIONS: ReadonlyArray<{
  value: TravelPreferences["stayTier"];
  label: string;
  hint: string;
}> = [
  {
    value: "BUDGET",
    label: "Budget",
    hint: "Clean hostels, homestays, and rail or bus connections.",
  },
  {
    value: "BALANCED",
    label: "Balanced",
    hint: "Well-rated boutique stays and flexible express transit.",
  },
  {
    value: "COMFORT",
    label: "Comfort",
    hint: "Premium resorts, heritage hotels, and fastest flight routes.",
  },
];

const INTEREST_OPTIONS = [
  "Mountains",
  "Beaches",
  "Heritage",
  "Nature",
  "Spiritual",
  "Metros",
  "Backwaters",
  "Wildlife",
  "Food",
] as const;

function OnboardingContent() {
  const { user, session, rotateSession, deleteAccount } = useAuth();
  const [prefs, setPrefs] = React.useState<TravelPreferences | null>(null);
  const [prefsLoading, setPrefsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [rotating, setRotating] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [retryNonce, setRetryNonce] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadPreferences() {
      setPrefsLoading(true);
      setLoadError(null);
      try {
        const res = await bffFetch("/preferences", {
          method: "GET",
          signal: controller.signal,
        });
        if (!active) return;
        if (!res.ok) {
          const err = await readApiError(res, "Could not load your travel preferences.");
          setLoadError(err.message);
          return;
        }
        const data = (await res.json()) as { preferences: TravelPreferences };
        setPrefs(data.preferences);
      } catch (err) {
        if (!active) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setLoadError("Unable to load preferences right now. Please try again.");
      } finally {
        if (active) setPrefsLoading(false);
      }
    }

    void loadPreferences();
    return () => {
      active = false;
      controller.abort();
    };
  }, [retryNonce]);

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
        const err = await readApiError(res, "Could not save your preferences.");
        setErrorMessage(err.message);
        return;
      }
      const data = (await res.json()) as { preferences: TravelPreferences };
      setPrefs(data.preferences);
      setStatusMessage(
        data.preferences.optInConsent
          ? `Travel preferences saved cleanly (profile version v${data.preferences.version}).`
          : "Saved with personalization consent turned off."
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
        const err = await readApiError(res, "Could not clear saved preferences.");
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
    setRotating(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const result = await rotateSession();
      if (!result.ok) {
        setErrorMessage(result.error || "Session rotation failed.");
        return;
      }
      setStatusMessage("Session refreshed cleanly with a new security token.");
    } finally {
      setRotating(false);
    }
  }

  async function handleDeleteAccount() {
    setDeleting(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const result = await deleteAccount();
      if (!result.ok) {
        setErrorMessage(result.error || "Could not delete account.");
        setDeleteDialogOpen(false);
      }
    } finally {
      setDeleting(false);
    }
  }

  function hasInterest(tag: string): boolean {
    if (!prefs) return false;
    const target = tag.toLowerCase();
    return prefs.interests.some((item) => item.toLowerCase() === target);
  }

  function toggleInterest(tag: string) {
    const target = tag.toLowerCase();
    setPrefs((prev) => {
      if (!prev) return prev;
      const exists = prev.interests.some((item) => item.toLowerCase() === target);
      const next = exists
        ? prev.interests.filter((item) => item.toLowerCase() !== target)
        : [...prev.interests, target].slice(0, 10);
      return { ...prev, interests: next };
    });
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      {/* Editorial Profile Header */}
      <Card>
        <CardHeader className="space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <Eyebrow>PROFILE &amp; TRAVEL STYLE</Eyebrow>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-hero-heading">
                Welcome, {user?.displayName}
              </h1>
              <p className="text-xs leading-relaxed text-ink-muted">
                {user?.isDemo
                  ? "Isolated demo sandbox session. Saved preferences expire automatically with your demo session."
                  : user?.email
                    ? `Signed in via Google (${user.email}). Tailor default trip styles and privacy consent below.`
                    : "Manage your Routefolio travel defaults and personalization consent."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {user?.isDemo ? (
                <Badge variant="sage">Demo Only</Badge>
              ) : (
                <Badge variant="success">Verified Google Account</Badge>
              )}
              {user?.role === "ADMIN" && !user.isDemo ? (
                <Badge variant="info">Administrator</Badge>
              ) : null}
            </div>
          </div>
        </CardHeader>

        {(statusMessage || errorMessage) && (
          <CardContent className="pt-0 space-y-2.5">
            {statusMessage ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-md border border-success/35 bg-success-bg px-3.5 py-2.5 text-xs font-medium text-success"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{statusMessage}</span>
              </div>
            ) : null}

            {errorMessage ? (
              <ErrorState
                variant="inline"
                title="Action could not be completed"
                message={errorMessage}
              />
            ) : null}
          </CardContent>
        )}
      </Card>

      {/* Consent-Based Travel Preferences Card */}
      <Card>
        <CardHeader>
          <CardTitle>Travel Preferences &amp; Budget Style</CardTitle>
          <CardDescription>
            Routefolio stores personalization preferences only when you opt in.
            Preferences guide destination suggestions and budget tiers without sharing
            personal identifiers with external AI providers.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {prefsLoading ? (
            <div className="space-y-4" role="status" aria-label="Loading preferences">
              <Skeleton className="h-16 w-full" />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
              <Skeleton className="h-24 w-full" />
            </div>
          ) : loadError || !prefs ? (
            <ErrorState
              title="Could not load preferences"
              message={loadError ?? "Preferences could not be loaded."}
              onRetry={() => setRetryNonce((n) => n + 1)}
            />
          ) : (
            <form
              id="preferences-form"
              onSubmit={(e) => void handleSavePreferences(e)}
              className="space-y-6"
            >
              {/* Explicit Opt-in Consent Toggle */}
              <label className="flex items-start gap-3 rounded-lg border border-border-subtle bg-muted-surface p-4 cursor-pointer transition-colors hover:border-border-strong">
                <input
                  type="checkbox"
                  checked={prefs.optInConsent}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setPrefs((prev) =>
                      prev ? { ...prev, optInConsent: checked } : prev
                    );
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary)] cursor-pointer"
                />
                <span className="space-y-1 text-xs min-w-0">
                  <span className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                    <span>Save my travel preferences</span>
                    <Badge variant="neutral" className="tabular-nums">
                      v{prefs.version}
                    </Badge>
                  </span>
                  <span className="block leading-relaxed text-ink-muted">
                    When unchecked, Routefolio skips personalized caching and uses neutral
                    planning defaults across India.
                  </span>
                </span>
              </label>

              {/* Budget / Stay Tier Selector Cards */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-ink-muted">
                  Preferred budget &amp; stay comfort
                </span>
                <div
                  role="radiogroup"
                  aria-label="Preferred budget and stay tier"
                  className="grid grid-cols-1 gap-3 sm:grid-cols-3"
                >
                  {STAY_TIER_OPTIONS.map((opt) => {
                    const active = prefs.stayTier === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() =>
                          setPrefs((prev) =>
                            prev ? { ...prev, stayTier: opt.value } : prev
                          )
                        }
                        className={cn(
                          "rf-focus flex flex-col items-start gap-1 rounded-lg border p-3.5 text-left transition-colors cursor-pointer",
                          active
                            ? "border-brand bg-sage text-sage-fg"
                            : "border-border-subtle bg-surface text-ink hover:border-border-strong hover:bg-muted-surface"
                        )}
                      >
                        <span className="font-display text-sm font-bold">
                          {opt.label}
                        </span>
                        <span
                          className={cn(
                            "text-[11px] leading-relaxed",
                            active ? "text-sage-fg/90" : "text-ink-muted"
                          )}
                        >
                          {opt.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Preferred Travel Mode & Trip Pace */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Preferred intercity travel" htmlFor="pref-transport-select">
                  <Select
                    value={prefs.transportMode}
                    onValueChange={(value) =>
                      setPrefs((prev) =>
                        prev
                          ? {
                              ...prev,
                              transportMode: value as TravelPreferences["transportMode"],
                            }
                          : prev
                      )
                    }
                  >
                    <SelectTrigger
                      id="pref-transport-select"
                      aria-label="Preferred intercity travel mode"
                    >
                      <SelectValue placeholder="Any transit mode" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ANY">Any (Train, Bus, or Flight)</SelectItem>
                      <SelectItem value="TRAIN">Train</SelectItem>
                      <SelectItem value="FLIGHT">Flight</SelectItem>
                      <SelectItem value="BUS">Bus</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>

                <Field label="Preferred trip pace" htmlFor="pref-pace-select">
                  <Select
                    value={prefs.pace}
                    onValueChange={(value) =>
                      setPrefs((prev) =>
                        prev
                          ? {
                              ...prev,
                              pace: value as TravelPreferences["pace"],
                            }
                          : prev
                      )
                    }
                  >
                    <SelectTrigger id="pref-pace-select" aria-label="Preferred trip pace">
                      <SelectValue placeholder="Balanced" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="RELAXED">
                        Relaxed (Unhurried mornings)
                      </SelectItem>
                      <SelectItem value="BALANCED">
                        Balanced (2–3 sights per day)
                      </SelectItem>
                      <SelectItem value="FAST">Active (Full-day exploration)</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              {/* Travel Interests */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-muted">
                    Travel interests
                  </span>
                  <span className="text-[11px] text-ink-muted tabular-nums">
                    {prefs.interests.length} selected
                  </span>
                </div>
                <div
                  role="group"
                  aria-label="Select travel interests"
                  className="flex flex-wrap gap-2"
                >
                  {INTEREST_OPTIONS.map((tag) => {
                    const selected = hasInterest(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleInterest(tag)}
                        className={cn(
                          "rf-focus rounded-full border px-3.5 py-1.5 text-xs transition-colors cursor-pointer",
                          selected
                            ? "border-transparent bg-brand font-semibold text-brand-fg"
                            : "border-border-subtle bg-surface font-medium text-ink-muted hover:border-border-strong hover:text-ink"
                        )}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Form Primary / Secondary Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    isLoading={saving}
                    loadingText="Saving..."
                  >
                    Save Preferences
                  </Button>
                  <Link
                    href="/plan"
                    className={buttonClasses({ variant: "outline", size: "md" })}
                  >
                    <Compass className="h-4 w-4 text-brand" aria-hidden="true" />
                    <span>Skip to Trip Planner</span>
                  </Link>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleWipePreferences()}
                >
                  Withdraw Consent &amp; Clear
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Security Session & Account Data Controls */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
            <CardTitle className="text-base">Session &amp; Data Controls</CardTitle>
          </div>
          <CardDescription>
            Your session runs through first-party HttpOnly cookies and can be rotated or
            permanently wiped at any time.
          </CardDescription>
        </CardHeader>

        <CardContent className="text-xs text-ink-muted space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border-subtle bg-muted-surface px-3.5 py-2.5">
            <span>
              Actor ID:{" "}
              <span className="font-mono text-ink">{user?.id.slice(0, 8)}...</span> ·
              Session expires:{" "}
              <span className="text-ink tabular-nums">
                {session?.expiresAt
                  ? new Date(session.expiresAt).toLocaleString()
                  : "Active"}
              </span>
            </span>
          </div>
        </CardContent>

        <CardFooter className="flex-wrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={rotating}
            loadingText="Rotating..."
            onClick={() => void handleRotate()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Rotate Session</span>
          </Button>

          <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
            <DialogTrigger asChild>
              <Button type="button" variant="ghost" size="sm" className="text-danger">
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete account &amp; data</span>
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Delete account and all saved data?</DialogTitle>
                <DialogDescription>
                  This permanently deletes your profile, saved destinations, travel
                  preferences, and any active sessions or drafts tied to this account.
                  This action cannot be undone.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline" size="sm" disabled={deleting}>
                    Cancel
                  </Button>
                </DialogClose>
                <Button
                  variant="danger"
                  size="sm"
                  isLoading={deleting}
                  loadingText="Deleting..."
                  onClick={() => void handleDeleteAccount()}
                >
                  Confirm permanent deletion
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </CardFooter>
      </Card>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <SiteShell>
      <ProtectedRoute allowedRoles={["USER", "ADMIN", "DEMO_USER"]}>
        <OnboardingContent />
      </ProtectedRoute>
    </SiteShell>
  );
}
