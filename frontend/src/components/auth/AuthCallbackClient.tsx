"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { RoutefolioLogo } from "@/components/brand/RoutefolioLogo";
import { bffFetch } from "@/lib/api-client";
import { readApiError, sanitizeClientReturnTo } from "@/lib/auth/types";

export function AuthCallbackClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshAuth } = useAuth();
  const processedRef = useRef(false);

  const oauthError = searchParams.get("error");
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  const [statusMessage, setStatusMessage] = useState(
    "Completing Google Sign-In and rotating your secure session..."
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mergedNotice, setMergedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (processedRef.current) return;
    processedRef.current = true;

    async function completeOAuth() {
      if (oauthError) {
        setErrorMessage(
          oauthError === "access_denied"
            ? "Google Sign-In was cancelled before completion."
            : `Google Sign-In returned an error (${oauthError}).`
        );
        return;
      }

      if (!code || !state) {
        setErrorMessage("Missing OAuth authorization code or state parameter.");
        return;
      }

      try {
        const res = await bffFetch("/auth/google/callback", {
          method: "POST",
          body: JSON.stringify({ code, state }),
        });

        if (!res.ok) {
          const detail = await readApiError(
            res,
            "Google Sign-In verification failed. Your OAuth transaction may have expired."
          );
          setErrorMessage(detail.message);
          return;
        }

        const payload = (await res.json()) as {
          returnTo?: string;
          mergedGuestTripsCount?: number;
        };

        await refreshAuth();

        if (payload.mergedGuestTripsCount && payload.mergedGuestTripsCount > 0) {
          setMergedNotice(
            `Merged ${payload.mergedGuestTripsCount} guest trip draft${
              payload.mergedGuestTripsCount === 1 ? "" : "s"
            } into your account.`
          );
        }

        setStatusMessage("Signed in successfully. Redirecting to your workspace...");
        const target = sanitizeClientReturnTo(payload.returnTo);
        router.replace(target);
      } catch {
        setErrorMessage("Network error while finalizing Google Sign-In.");
      }
    }

    void completeOAuth();
  }, [code, oauthError, refreshAuth, router, state]);

  return (
    <main className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-border-subtle bg-surface p-7 sm:p-8 space-y-5">
        <RoutefolioLogo />

        {errorMessage ? (
          <div className="space-y-4">
            <div className="text-[11px] font-bold uppercase tracking-[0.10em] text-terracotta">
              AUTHENTICATION INTERRUPTED
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight">
              Could not complete Google Sign-In.
            </h1>
            <div
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-bg px-4 py-3 text-sm text-danger"
            >
              {errorMessage}
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/login"
                className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-brand-fg hover:bg-brand-hover"
              >
                Back to Sign In
              </Link>
              <Link
                href="/"
                className="rounded-lg border border-border-subtle bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-muted-surface"
              >
                Explore Home
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-brand">
              <span className="h-2.5 w-2.5 rounded-full bg-brand animate-pulse" />
              <span>Verifying OpenID Connect token</span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight">
              Signing you in...
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed">{statusMessage}</p>
            {mergedNotice ? (
              <div className="rounded-lg border border-success/30 bg-success-bg px-3.5 py-2.5 text-xs font-medium text-success">
                {mergedNotice}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </main>
  );
}
