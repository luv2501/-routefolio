import { Suspense } from "react";
import { RoutefolioLogo } from "@/components/brand/RoutefolioLogo";
import { LoginClient } from "@/components/auth/LoginClient";

function LoginFallback() {
  return (
    <main className="min-h-screen bg-canvas text-ink flex items-center justify-center p-6">
      <div className="rounded-xl border border-border-subtle bg-surface p-8 space-y-3 text-center">
        <RoutefolioLogo />
        <p className="text-sm text-ink-muted">Loading sign-in workspace...</p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginClient />
    </Suspense>
  );
}
