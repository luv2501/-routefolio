"use client";

import React, { useEffect, useState } from "react";
import { AdminPortalShell } from "@/components/admin/AdminPortalShell";
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
} from "@/components/ui";
import { listAdminAuditLogsBff, type AdminAuditLogDto } from "@/lib/admin-api";

export function AdminAuditLogsClient() {
  const [actionFilter, setActionFilter] = useState("");
  const [resourceFilter, setResourceFilter] = useState("");
  const [page, setPage] = useState(1);

  const [logs, setLogs] = useState<AdminAuditLogDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await listAdminAuditLogsBff(
          {
            action: actionFilter || undefined,
            resourceType: resourceFilter || undefined,
            page,
            pageSize: 25,
          },
          controller.signal
        );
        if (!active) return;
        setLogs(res.logs);
        setTotalCount(res.totalCount);
        setTotalPages(res.totalPages);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Could not load audit trail.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [actionFilter, resourceFilter, page]);

  return (
    <AdminPortalShell
      title="Platform Audit Logs"
      description="Filter immutable audit trail events across booking holds, payment outcomes, refunds, cancellations, and admin inventory changes."
    >
      <div className="space-y-4">
        <Card>
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              <Input
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value);
                  setPage(1);
                }}
                placeholder="Filter exact action (e.g. BOOKING_HELD)"
                className="h-9 w-full sm:w-64 text-xs"
              />
              <select
                aria-label="Filter by resource type"
                value={resourceFilter}
                onChange={(e) => {
                  setResourceFilter(e.target.value);
                  setPage(1);
                }}
                className="rf-focus h-9 rounded-md border border-border-subtle bg-surface px-3 text-xs text-ink"
              >
                <option value="">All Resource Types</option>
                <option value="BOOKING">BOOKING</option>
                <option value="PAYMENT_ORDER">PAYMENT_ORDER</option>
                <option value="SANDBOX_HOTEL">SANDBOX_HOTEL</option>
                <option value="SANDBOX_TRANSPORT">SANDBOX_TRANSPORT</option>
              </select>
            </div>
            <Badge variant="neutral" className="tabular-nums">
              {totalCount} events
            </Badge>
          </CardContent>
        </Card>

        {loading ? (
          <LoadingState title="Loading audit logs..." />
        ) : error ? (
          <ErrorState title="Could not load audit logs" message={error} />
        ) : logs.length === 0 ? (
          <EmptyState
            title="No audit log entries match your filter"
            description="Clear filters above to view all recorded system and admin actions."
          />
        ) : (
          <div className="space-y-2.5">
            {logs.map((log) => (
              <Card key={log.id}>
                <CardContent className="space-y-2 p-4">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="sage">{log.action}</Badge>
                      <span className="font-mono text-xs text-ink">
                        {log.resourceType}:{log.resourceId}
                      </span>
                    </div>
                    <span className="text-xs text-ink-muted tabular-nums">
                      {new Date(log.createdAt).toLocaleString("en-IN")}
                    </span>
                  </div>

                  <div className="text-xs text-ink-muted">
                    Actor:{" "}
                    <span className="font-medium text-ink">
                      {log.actorEmail ||
                        log.actorDisplayName ||
                        log.actorUserId ||
                        "System"}
                    </span>{" "}
                    {log.actorRole ? `(${log.actorRole})` : ""}{" "}
                    {log.actorIsDemo ? "· Demo" : ""}
                  </div>

                  {log.metadata ? (
                    <pre className="overflow-x-auto rounded bg-muted-surface p-2 text-[11px] text-ink-muted">
                      {JSON.stringify(log.metadata, null, 2)}
                    </pre>
                  ) : null}
                </CardContent>
              </Card>
            ))}

            {totalPages > 1 ? (
              <div className="flex items-center justify-between pt-2 text-xs text-ink-muted">
                <span>
                  Page {page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </AdminPortalShell>
  );
}
