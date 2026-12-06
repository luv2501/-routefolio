import { Suspense } from "react";
import { AuthCallbackClient } from "@/components/auth/AuthCallbackClient";
import { RoutefolioLogo } from "@/components/brand/RoutefolioLogo";

function CallbackFallback() {
  return (
    <main className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-border-subtle bg-surface p-8 space-y-3">
        <RoutefolioLogo />
        <p className="text-sm text-ink-muted">Validating Google Sign-In response...</p>
      </div>
    </main>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<CallbackFallback />}>
      <AuthCallbackClient />
    </Suspense>
  );
}
