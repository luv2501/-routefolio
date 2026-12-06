"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { RoutefolioLogo } from "@/components/brand/RoutefolioLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { bffFetch } from "@/lib/api-client";
import { readApiError } from "@/lib/auth/types";

interface AdminPingResponse {
  ok: boolean;
  scope: string;
  adminUserId: string;
  role: string;
}

function AdminContent() {
  const { user, logout } = useAuth();
  const [pingResult, setPingResult] = useState<AdminPingResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function verifyAdminApi() {
      try {
        const res = await bffFetch("/admin/ping", { method: "GET" });
        if (!active) return;
        if (!res.ok) {
          const err = await readApiError(res, "Admin verification failed.");
          setError(err.message);
          return;
        }
        const data = (await res.json()) as AdminPingResponse;
        setPingResult(data);
      } catch {
        if (active) setError("Could not reach backend admin RBAC endpoint.");
      }
    }
    void verifyAdminApi();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-canvas text-ink px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="flex items-center justify-between gap-3">
          <Link href="/" className="hover:opacity-90">
            <RoutefolioLogo />
          </Link>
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

        <section className="rounded-xl border border-border-subtle bg-surface p-7 space-y-4">
          <span className="inline-flex rounded-full bg-sage px-3 py-1 text-xs font-semibold text-sage-fg">
            ADMIN RBAC VERIFIED
          </span>
          <h1 className="font-display text-2xl font-bold">
            Admin Access Confirmed ({user?.displayName})
          </h1>
          {pingResult ? (
            <div className="rounded-lg border border-success/30 bg-success-bg p-4 text-xs text-success">
              Backend `/api/v1/admin/ping` accepted role `{pingResult.role}` for actor{" "}
              <span className="font-mono">{pingResult.adminUserId}</span>.
            </div>
          ) : error ? (
            <div className="rounded-lg border border-danger/30 bg-danger-bg p-4 text-xs text-danger">
              {error}
            </div>
          ) : (
            <div className="text-xs text-ink-muted">
              Verifying server-side admin RBAC middleware...
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function AdminPage() {
  return (
    <ProtectedRoute allowedRoles={["ADMIN"]} disallowDemo>
      <AdminContent />
    </ProtectedRoute>
  );
}
