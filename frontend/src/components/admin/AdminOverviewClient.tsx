"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  Compass,
  IndianRupee,
  ReceiptText,
  Users,
} from "lucide-react";
import { AdminPortalShell } from "@/components/admin/AdminPortalShell";
import {
  Badge,
  buttonClasses,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  LoadingState,
} from "@/components/ui";
import { getAdminOverviewBff, type AdminOverviewDto } from "@/lib/admin-api";
import { formatInrFromPaise } from "@/lib/auth/types";

export function AdminOverviewClient() {
  const [data, setData] = useState<AdminOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadOverview() {
      setLoading(true);
      setError(null);
      try {
        const res = await getAdminOverviewBff(controller.signal);
        if (!active) return;
        setData(res);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Could not load admin overview.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadOverview();
    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadNonce]);

  return (
    <AdminPortalShell
      title="Platform Overview"
      description="Monitor active accounts, saved trips, simulated bookings, integer-paise payment volume, sandbox inventory health, and recent audit activity."
    >
      {loading ? (
        <LoadingState title="Loading admin overview metrics..." />
      ) : error || !data ? (
        <ErrorState
          title="Could not load admin overview"
          message={error ?? "Admin overview data unavailable."}
          onRetry={() => setReloadNonce((n) => n + 1)}
        />
      ) : (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between text-xs">
                  <span>Accounts</span>
                  <Users className="h-4 w-4 text-brand" aria-hidden="true" />
                </CardDescription>
                <CardTitle className="font-display text-2xl tabular-nums">
                  {data.metrics.usersTotal}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-ink-muted tabular-nums">
                {data.metrics.usersActive} active · {data.metrics.usersDemo} demo
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between text-xs">
                  <span>Saved Trips &amp; Bookings</span>
                  <Compass className="h-4 w-4 text-brand" aria-hidden="true" />
                </CardDescription>
                <CardTitle className="font-display text-2xl tabular-nums">
                  {data.metrics.tripsTotal} / {data.metrics.bookingsTotal}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-ink-muted tabular-nums">
                {data.metrics.bookingsByStatus.CONFIRMED} confirmed ·{" "}
                {data.metrics.bookingsByStatus.HELD} held
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between text-xs">
                  <span>Simulated Payment Volume</span>
                  <IndianRupee className="h-4 w-4 text-brand" aria-hidden="true" />
                </CardDescription>
                <CardTitle className="font-display text-2xl tabular-nums">
                  {formatInrFromPaise(data.metrics.succeededPaymentVolumePaise)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-ink-muted">
                Sum of SUCCEEDED sandbox orders
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between text-xs">
                  <span>Active Sandbox Inventory</span>
                  <Boxes className="h-4 w-4 text-brand" aria-hidden="true" />
                </CardDescription>
                <CardTitle className="font-display text-2xl tabular-nums">
                  {data.metrics.hotelsActive} / {data.metrics.transportsActive}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-ink-muted tabular-nums">
                Stays ({data.metrics.hotelsActive}/{data.metrics.hotelsTotal}) · Routes (
                {data.metrics.transportsActive}/{data.metrics.transportsTotal})
              </CardContent>
            </Card>
          </div>

          {/* Booking Status Breakdown */}
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Bookings by Lifecycle State</CardTitle>
                <CardDescription>
                  Cross-platform distribution across draft, active holds, confirmations,
                  cancellations, and expirations.
                </CardDescription>
              </div>
              <Link
                href="/admin/bookings"
                className={buttonClasses({ variant: "outline", size: "sm" })}
              >
                <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Manage Bookings</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2.5 tabular-nums">
              {Object.entries(data.metrics.bookingsByStatus).map(([status, count]) => (
                <div
                  key={status}
                  className="flex items-center gap-2 rounded-lg border border-border-subtle bg-muted-surface px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-ink">{status}</span>
                  <Badge variant={status === "CONFIRMED" ? "success" : "neutral"}>
                    {count}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Recent Audit Logs */}
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Recent Audit Events</CardTitle>
                <CardDescription>
                  Latest 10 audited booking, payment, cancellation, and inventory events.
                </CardDescription>
              </div>
              <Link
                href="/admin/audit-logs"
                className={buttonClasses({ variant: "outline", size: "sm" })}
              >
                <span>Open Full Audit Feed</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {data.recentAuditLogs.length === 0 ? (
                <p className="text-xs text-ink-muted">No audit entries recorded yet.</p>
              ) : (
                data.recentAuditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col gap-1 rounded-lg border border-border-subtle bg-surface px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="sage">{log.action}</Badge>
                        <span className="font-mono text-[11px] text-ink-muted">
                          {log.resourceType}:{log.resourceId.slice(0, 8)}
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-muted">
                        Actor:{" "}
                        {log.actorEmail ||
                          log.actorDisplayName ||
                          log.actorUserId ||
                          "System"}{" "}
                        {log.actorRole ? `(${log.actorRole})` : ""}
                      </p>
                    </div>
                    <span className="text-[11px] text-ink-muted tabular-nums shrink-0">
                      {new Date(log.createdAt).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </AdminPortalShell>
  );
}
