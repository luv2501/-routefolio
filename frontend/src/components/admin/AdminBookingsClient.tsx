"use client";

import React, { useEffect, useState } from "react";
import { Search, XCircle } from "lucide-react";
import { AdminPortalShell } from "@/components/admin/AdminPortalShell";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
} from "@/components/ui";
import {
  listAdminBookingsBff,
  updateAdminBookingStatusBff,
  type AdminBookingItemSummaryDto,
} from "@/lib/admin-api";
import { formatInrFromPaise } from "@/lib/auth/types";
import type { BookingStatus } from "@/lib/bookings-api";

export function AdminBookingsClient() {
  const [bookings, setBookings] = useState<AdminBookingItemSummaryDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<BookingStatus | "">("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(searchInput);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await listAdminBookingsBff(
          { q: debouncedQ, status: statusFilter, page, pageSize: 15 },
          controller.signal
        );
        if (!active) return;
        setBookings(res.bookings);
        setTotalCount(res.totalCount);
        setTotalPages(res.totalPages);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Could not load platform bookings."
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [debouncedQ, statusFilter, page]);

  const handleAdminCancel = async (booking: AdminBookingItemSummaryDto) => {
    setBusyId(booking.id);
    setActionMsg(null);
    setError(null);
    try {
      const updated = await updateAdminBookingStatusBff(booking.id, {
        status: "CANCELLED",
        reason: "Cancelled by administrator via Admin Portal",
      });
      setBookings((prev) => prev.map((b) => (b.id === booking.id ? updated : b)));
      setActionMsg(
        `Updated ${booking.bookingRef} to CANCELLED (audit log recorded).`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not cancel selected booking."
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminPortalShell
      title="Platform Bookings"
      description="Search and filter simulated bookings across all users, review payment states, and perform audited cancellations."
    >
      <div className="space-y-4">
        {/* Controls */}
        <Card>
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by RF code, traveler, or user email..."
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter bookings by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as BookingStatus | "");
                  setPage(1);
                }}
                className="rf-focus h-9 rounded-md border border-border-subtle bg-surface px-3 text-xs text-ink"
              >
                <option value="">All Statuses</option>
                <option value="HELD">HELD</option>
                <option value="CONFIRMED">CONFIRMED</option>
                <option value="CANCELLED">CANCELLED</option>
                <option value="EXPIRED">EXPIRED</option>
                <option value="DRAFT">DRAFT</option>
              </select>
              <Badge variant="neutral" className="tabular-nums">
                {totalCount} total
              </Badge>
            </div>
          </CardContent>
        </Card>

        {actionMsg ? (
          <div className="rounded-lg border border-brand/40 bg-brand-soft/30 px-4 py-2.5 text-xs font-medium text-ink">
            {actionMsg}
          </div>
        ) : null}

        {loading ? (
          <LoadingState title="Loading platform bookings..." />
        ) : error ? (
          <ErrorState title="Could not load bookings" message={error} />
        ) : bookings.length === 0 ? (
          <EmptyState
            title="No bookings found"
            description="Adjust your search term or status filter."
          />
        ) : (
          <div className="space-y-3">
            {bookings.map((booking) => {
              const canCancel =
                booking.status === "HELD" || booking.status === "CONFIRMED";
              return (
                <Card key={booking.id}>
                  <CardHeader className="pb-2">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border border-border-subtle bg-muted-surface px-2 py-0.5 font-mono text-xs font-bold text-ink">
                          {booking.bookingRef}
                        </span>
                        <Badge
                          variant={
                            booking.status === "CONFIRMED"
                              ? "success"
                              : booking.status === "HELD"
                                ? "sage"
                                : "warning"
                          }
                        >
                          {booking.status}
                        </Badge>
                        {booking.latestPaymentStatus ? (
                          <Badge variant="neutral">
                            Pay: {booking.latestPaymentStatus}
                          </Badge>
                        ) : null}
                      </div>
                      <span className="font-display text-lg font-bold text-ink tabular-nums">
                        {formatInrFromPaise(booking.totalPaise)}
                      </span>
                    </div>
                    <CardTitle className="text-sm pt-1">
                      Lead: {booking.leadTravelerName} · Account:{" "}
                      {booking.user.email || booking.user.displayName} ({booking.user.role})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-2 pt-0 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-xs text-ink-muted tabular-nums">
                      {booking.itemsCount} items · Created{" "}
                      {new Date(booking.createdAt).toLocaleString("en-IN")}
                    </span>

                    {canCancel ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        isLoading={busyId === booking.id}
                        loadingText="Cancelling..."
                        onClick={() => void handleAdminCancel(booking)}
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Cancel Booking</span>
                      </Button>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}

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
