"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { RoutefolioLogo } from "@/components/brand/RoutefolioLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { bffFetch } from "@/lib/api-client";
import { type GuestDraft, readApiError, sanitizeClientReturnTo } from "@/lib/auth/types";

type AuthMode = "signin" | "signup";

interface DemoOtpChallenge {
  challengeId: string;
  demoOtpCode: string;
  expiresInSeconds: number;
  notice: string;
}

const PRESET_DEMO_PHONES = ["9000000001", "9000000002", "9000000003"] as const;

export function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoading: authLoading, refreshAuth, logout } = useAuth();

  const safeReturnTo = sanitizeClientReturnTo(searchParams.get("returnTo"));
  const initialMode: AuthMode =
    searchParams.get("mode") === "signup" ? "signup" : "signin";
  const queryError = searchParams.get("error");

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [guestDraftCount, setGuestDraftCount] = useState(0);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [guestBusy, setGuestBusy] = useState(false);

  const [demoOpen, setDemoOpen] = useState(false);
  const [demoPhone, setDemoPhone] = useState("9000000001");
  const [otpChallenge, setOtpChallenge] = useState<DemoOtpChallenge | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoStatus, setDemoStatus] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const [authError, setAuthError] = useState<string | null>(
    queryError ? "Sign-in was interrupted or expired. Please try again." : null
  );

  useEffect(() => {
    let active = true;
    async function loadGuestDrafts() {
      try {
        const res = await bffFetch("/auth/guest/drafts", { method: "GET" });
        if (!res.ok || !active) return;
        const data = (await res.json()) as { drafts?: GuestDraft[] };
        if (active && Array.isArray(data.drafts)) {
          setGuestDraftCount(data.drafts.length);
        }
      } catch {
        // Ignore guest draft check errors on sign-in screen
      }
    }
    void loadGuestDrafts();
    return () => {
      active = false;
    };
  }, []);

  async function handleGoogleSignIn() {
    setAuthError(null);
    setGoogleBusy(true);
    try {
      const res = await bffFetch(
        `/auth/google/url?returnTo=${encodeURIComponent(safeReturnTo)}`,
        { method: "GET" }
      );
      if (!res.ok) {
        const err = await readApiError(res, "Unable to start Google Sign-In.");
        setAuthError(err.message);
        setGoogleBusy(false);
        return;
      }
      const data = (await res.json()) as { authorizationUrl: string };
      window.location.assign(data.authorizationUrl);
    } catch {
      setAuthError("Could not connect to Google Sign-In. Please retry.");
      setGoogleBusy(false);
    }
  }

  async function handleRequestDemoOtp() {
    setAuthError(null);
    setDemoStatus(null);
    setDemoBusy(true);
    try {
      const res = await bffFetch("/auth/demo-otp/request", {
        method: "POST",
        body: JSON.stringify({ demoPhone }),
      });
      if (!res.ok) {
        const err = await readApiError(res, "Could not generate a demo code.");
        setDemoStatus({ kind: "error", text: err.message });
        setDemoBusy(false);
        return;
      }
      const data = (await res.json()) as DemoOtpChallenge;
      setOtpChallenge(data);
      setOtpInput("");
      setDemoBusy(false);
    } catch {
      setDemoStatus({
        kind: "error",
        text: "Network error while requesting demo verification code.",
      });
      setDemoBusy(false);
    }
  }

  async function handleVerifyDemoOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!otpChallenge) return;
    setAuthError(null);
    setDemoStatus(null);
    setDemoBusy(true);
    try {
      const res = await bffFetch("/auth/demo-otp/verify", {
        method: "POST",
        body: JSON.stringify({
          challengeId: otpChallenge.challengeId,
          demoPhone,
          otp: otpInput.trim(),
        }),
      });
      if (!res.ok) {
        const err = await readApiError(
          res,
          "Verification failed. Check the demo code shown above."
        );
        setDemoStatus({ kind: "error", text: err.message });
        setDemoBusy(false);
        return;
      }

      const payload = (await res.json()) as { mergedGuestTripsCount?: number };
      await refreshAuth();
      setDemoStatus({
        kind: "success",
        text:
          payload.mergedGuestTripsCount && payload.mergedGuestTripsCount > 0
            ? `Demo session active (${payload.mergedGuestTripsCount} guest draft merged). Opening workspace...`
            : "Demo session active. Opening your isolated trip workspace...",
      });
      router.replace(safeReturnTo);
    } catch {
      setDemoStatus({
        kind: "error",
        text: "Network error while verifying demo code.",
      });
      setDemoBusy(false);
    }
  }

  async function handleContinueAsGuest() {
    setAuthError(null);
    setGuestBusy(true);
    try {
      const res = await bffFetch("/auth/guest", { method: "POST" });
      if (!res.ok) {
        const err = await readApiError(res, "Could not start guest planning session.");
        setAuthError(err.message);
        setGuestBusy(false);
        return;
      }
      router.push("/plan");
    } catch {
      setAuthError("Could not start guest planning session.");
      setGuestBusy(false);
    }
  }

  const isSignIn = mode === "signin";

  return (
    <div className="min-h-screen bg-canvas text-ink px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Minimal top bar matching approved auth design */}
        <header className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink transition-colors"
          >
            <svg
              className="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            Back to Explore
          </Link>

          <ThemeToggle />
        </header>

        {/* Main Split Auth Card */}
        <div className="mx-auto max-w-5xl rounded-xl border border-border-subtle bg-surface overflow-hidden grid grid-cols-1 md:grid-cols-12 min-w-0 shadow-[0_14px_40px_-24px_rgba(22,26,24,0.22)]">
          {/* Left Column: Auth Form */}
          <div className="md:col-span-6 p-6 sm:p-9 lg:p-11 flex flex-col justify-between gap-7 min-w-0">
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-3">
                <Link href="/" className="inline-flex items-center hover:opacity-90">
                  <RoutefolioLogo />
                </Link>
              </div>

              {/* Conditional Guest Trip Draft Merge Notice */}
              {guestDraftCount > 0 ? (
                <div className="rounded-lg border border-border-subtle bg-sage px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-sage-fg">
                  <svg
                    className="h-4 w-4 shrink-0 mt-0.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 16v-4M12 8h.01" />
                  </svg>
                  <span>
                    {guestDraftCount === 1
                      ? "Your unsaved trip draft will be saved automatically when you sign in."
                      : `Your ${guestDraftCount} unsaved trip drafts will be saved automatically when you sign in.`}
                  </span>
                </div>
              ) : null}

              {/* Active Session Banner if user already signed in */}
              {!authLoading && user ? (
                <div className="rounded-lg border border-success/30 bg-success-bg px-4 py-3 space-y-2.5 text-xs">
                  <div className="font-semibold text-success">
                    Signed in as {user.displayName} (
                    {user.isDemo ? "Demo Profile" : user.role})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={safeReturnTo}
                      className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-brand-fg hover:bg-brand-hover"
                    >
                      Continue to workspace
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        void logout(`/login?returnTo=${encodeURIComponent(safeReturnTo)}`)
                      }
                      className="rounded-lg border border-border-subtle bg-surface px-3 py-1.5 font-medium text-ink hover:bg-muted-surface cursor-pointer"
                    >
                      Switch account
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Compact Mobile Photo Header */}
              <div className="md:hidden relative h-32 rounded-lg overflow-hidden border border-border-subtle">
                <Image
                  src="/images/auth/munnar-tea-fields-auth.jpg"
                  alt="Misty curved mountain road through green tea plantations in Munnar, Kerala"
                  fill
                  sizes="100vw"
                  className="object-cover"
                  priority
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-3 text-white">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-white/80">
                    Munnar, Kerala
                  </div>
                  <div className="font-display text-sm font-bold leading-snug">
                    Carving routes, creating memories.
                  </div>
                  <div className="text-[11px] text-white/85">
                    Discover India. Plan your trip. Make memories.
                  </div>
                </div>
              </div>

              {/* Auth Copy */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-[0.10em] text-terracotta">
                  {isSignIn ? "WELCOME BACK" : "GET STARTED"}
                </div>
                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight leading-tight">
                  {isSignIn ? "Sign in to Routefolio." : "Create your account."}
                </h1>
                <p className="text-sm text-ink-muted leading-relaxed">
                  {isSignIn
                    ? "Pick up your saved trip plans, favorite places, and demo bookings."
                    : "Save favorite Indian destinations, customize trip plans, and keep everything in one place."}
                </p>
              </div>

              {/* Mode Switcher */}
              <div
                className="grid grid-cols-2 rounded-lg border border-border-subtle bg-muted-surface p-1 text-xs font-semibold"
                role="tablist"
                aria-label="Authentication mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSignIn}
                  onClick={() => setMode("signin")}
                  className={`rounded-md py-2 transition-colors cursor-pointer ${
                    isSignIn
                      ? "bg-surface text-ink shadow-xs"
                      : "bg-transparent text-ink-muted hover:text-ink"
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isSignIn}
                  onClick={() => setMode("signup")}
                  className={`rounded-md py-2 transition-colors cursor-pointer ${
                    !isSignIn
                      ? "bg-surface text-ink shadow-xs"
                      : "bg-transparent text-ink-muted hover:text-ink"
                  }`}
                >
                  Create account
                </button>
              </div>

              {authError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-danger/30 bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger"
                >
                  {authError}
                </div>
              ) : null}

              {/* Official Google Identity Sign-In Button */}
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={googleBusy}
                className="w-full min-h-[44px] rounded-lg px-4 py-2.5 flex items-center justify-center gap-3 text-sm font-medium border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: "var(--gsi-bg)",
                  color: "var(--gsi-fg)",
                  borderColor: "var(--gsi-border)",
                }}
              >
                <svg
                  className="w-[18px] h-[18px] shrink-0"
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                >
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
                <span>
                  {googleBusy
                    ? "Connecting to Google..."
                    : isSignIn
                      ? "Sign in with Google"
                      : "Sign up with Google"}
                </span>
              </button>

              {/* Divider */}
              <div className="flex items-center gap-3 text-xs text-ink-muted">
                <div className="h-px flex-1 bg-border-subtle" />
                <span>OR</span>
                <div className="h-px flex-1 bg-border-subtle" />
              </div>

              {/* Collapsed-by-default Demo Sandbox Accordion */}
              <div>
                <button
                  type="button"
                  onClick={() => setDemoOpen((prev) => !prev)}
                  aria-expanded={demoOpen}
                  aria-controls="demoPanel"
                  className="w-full rounded-lg border border-border-subtle bg-surface px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-ink hover:bg-muted-surface transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <span>Try a demo account</span>
                    <span className="rounded-full bg-sage px-2 py-0.5 text-[10px] font-bold text-sage-fg">
                      Demo Only
                    </span>
                  </span>
                  <svg
                    className={`h-4 w-4 text-ink-muted transition-transform ${
                      demoOpen ? "rotate-180" : ""
                    }`}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>

                {demoOpen ? (
                  <div
                    id="demoPanel"
                    className="mt-2.5 rounded-lg border border-border-subtle bg-muted-surface p-4 space-y-3"
                  >
                    <p className="text-xs leading-relaxed text-ink-muted">
                      Explore AI trip planning and sandbox booking in an isolated demo
                      profile using a test Indian phone number.
                    </p>

                    {!otpChallenge ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap gap-1.5">
                          {PRESET_DEMO_PHONES.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setDemoPhone(preset)}
                              className={`rounded-full px-2.5 py-1 text-[11px] font-medium border tabular-nums transition-colors cursor-pointer ${
                                demoPhone === preset
                                  ? "bg-sage border-brand/40 text-sage-fg"
                                  : "bg-surface border-border-subtle text-ink-muted hover:text-ink"
                              }`}
                            >
                              +91 {preset.slice(0, 5)} {preset.slice(5)}
                            </button>
                          ))}
                        </div>

                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                            Demo phone number
                          </span>
                          <div className="flex rounded-lg border border-border-subtle bg-surface overflow-hidden">
                            <span className="px-3 py-2 text-xs font-semibold border-r border-border-subtle text-ink-muted tabular-nums">
                              +91
                            </span>
                            <input
                              type="tel"
                              value={demoPhone}
                              onChange={(e) => setDemoPhone(e.target.value)}
                              maxLength={14}
                              placeholder="90000 00001"
                              className="flex-1 bg-transparent px-3 py-2 text-sm text-ink outline-none tabular-nums"
                            />
                          </div>
                        </label>

                        <button
                          type="button"
                          onClick={() => void handleRequestDemoOtp()}
                          disabled={demoBusy}
                          className="w-full rounded-lg border border-border-subtle bg-surface py-2.5 text-xs font-semibold text-ink hover:bg-canvas transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {demoBusy ? "Generating demo code..." : "Get demo code"}
                        </button>
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => void handleVerifyDemoOtp(e)}
                        className="space-y-2.5"
                      >
                        <div className="rounded-lg border border-success/30 bg-success-bg px-3 py-2 flex items-center justify-between gap-2 text-xs text-success">
                          <span>
                            Demo verification code (expires in{" "}
                            {Math.round(otpChallenge.expiresInSeconds / 60)}m):
                          </span>
                          <span className="font-display text-base font-bold tracking-[0.14em] tabular-nums">
                            {otpChallenge.demoOtpCode}
                          </span>
                        </div>

                        <div className="flex gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={otpInput}
                            onChange={(e) => setOtpInput(e.target.value)}
                            placeholder="Enter 6-digit code"
                            aria-label="Demo verification code"
                            className="flex-1 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm text-ink outline-none tabular-nums"
                          />
                          <button
                            type="submit"
                            disabled={demoBusy}
                            className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-brand-fg hover:bg-brand-hover transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {demoBusy ? "Checking..." : "Enter demo"}
                          </button>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-ink-muted">
                          <span>Phone: +91 {demoPhone}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setOtpChallenge(null);
                              setDemoStatus(null);
                              setOtpInput("");
                            }}
                            className="underline hover:text-ink cursor-pointer"
                          >
                            Change number
                          </button>
                        </div>
                      </form>
                    )}

                    {demoStatus ? (
                      <div
                        className={`text-xs font-medium ${
                          demoStatus.kind === "success" ? "text-success" : "text-danger"
                        }`}
                      >
                        {demoStatus.text}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* Guest Exploration Link */}
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => void handleContinueAsGuest()}
                  disabled={guestBusy}
                  className="text-xs font-medium text-ink-muted underline underline-offset-4 hover:text-ink cursor-pointer disabled:opacity-60"
                >
                  {guestBusy
                    ? "Starting guest session..."
                    : "Continue as guest with temporary trip drafts"}
                </button>
              </div>
            </div>

            {/* Footer Switcher */}
            <p className="text-center text-xs text-ink-muted pt-1">
              {isSignIn ? "New to Routefolio? " : "Already have an account? "}
              <button
                type="button"
                onClick={() => setMode(isSignIn ? "signup" : "signin")}
                className="font-semibold text-brand underline cursor-pointer"
              >
                {isSignIn ? "Create an account" : "Sign in"}
              </button>
            </p>
          </div>

          {/* Right Column: Munnar Visual Showcase */}
          <div className="hidden md:block md:col-span-6 p-4 min-w-0">
            <figure className="relative h-full min-h-[540px] rounded-lg overflow-hidden border border-border-subtle">
              <Image
                src="/images/auth/munnar-tea-fields-auth.jpg"
                alt="Scenic misty winding road through emerald tea plantations in Munnar, Kerala"
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover"
                priority
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

              <div className="absolute top-4 left-4">
                <span className="text-[11px] font-medium px-3 py-1 rounded-full bg-black/50 text-white border border-white/20">
                  Munnar, Kerala
                </span>
              </div>

              <figcaption className="absolute inset-x-0 bottom-0 p-6 sm:p-7 space-y-1.5 text-white">
                <div className="font-display text-2xl font-bold leading-snug">
                  Carving routes, creating memories.
                </div>
                <p className="text-sm text-white/90 leading-relaxed">
                  Discover India. Plan your trip. Make memories.
                </p>
                <div className="pt-1 text-[11px] text-white/70">
                  Photo: Midhun Subhash (Wikimedia Commons · CC0)
                </div>
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
    </div>
  );
}
