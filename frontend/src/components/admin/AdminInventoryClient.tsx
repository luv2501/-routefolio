"use client";

import React, { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { AdminPortalShell } from "@/components/admin/AdminPortalShell";
import {
  Badge,
  Button,
  Card,
  CardContent,
  ErrorState,
  Input,
  LoadingState,
} from "@/components/ui";
import {
  listAdminInventoryBff,
  updateAdminInventoryItemBff,
  type AdminHotelInventoryDto,
  type AdminTransportInventoryDto,
} from "@/lib/admin-api";
import { formatInrFromPaise } from "@/lib/auth/types";

export function AdminInventoryClient() {
  const [typeFilter, setTypeFilter] = useState<"all" | "hotel" | "transport">("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [page, setPage] = useState(1);

  const [hotels, setHotels] = useState<AdminHotelInventoryDto[]>([]);
  const [transports, setTransports] = useState<AdminTransportInventoryDto[]>([]);
  const [counts, setCounts] = useState({
    hotelsTotal: 0,
    hotelsActive: 0,
    transportsTotal: 0,
    transportsActive: 0,
  });

  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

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
        const res = await listAdminInventoryBff(
          { type: typeFilter, q: debouncedQ, page, pageSize: 12 },
          controller.signal
        );
        if (!active) return;
        setHotels(res.hotels);
        setTransports(res.transports);
        setCounts(res.counts);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Could not load sandbox inventory."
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
  }, [typeFilter, debouncedQ, page]);

  const handleToggleActive = async (
    type: "hotel" | "transport",
    id: string,
    nextActive: boolean,
    label: string
  ) => {
    setBusyKey(`${type}:${id}:toggle`);
    setFeedback(null);
    setError(null);
    try {
      const updated = await updateAdminInventoryItemBff(type, id, {
        isActive: nextActive,
      });
      if (updated.type === "hotel") {
        setHotels((prev) =>
          prev.map((h) =>
            h.id === id ? (updated.item as AdminHotelInventoryDto) : h
          )
        );
      } else {
        setTransports((prev) =>
          prev.map((t) =>
            t.id === id ? (updated.item as AdminTransportInventoryDto) : t
          )
        );
      }
      setFeedback(
        `${label} marked ${nextActive ? "ACTIVE" : "INACTIVE"} (logged to audit trail).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to toggle inventory.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveRate = async (
    type: "hotel" | "transport",
    id: string,
    currentPaise: number,
    label: string
  ) => {
    const draftStr = rateDrafts[id] ?? String(currentPaise);
    const parsedPaise = Number(draftStr);
    if (!Number.isInteger(parsedPaise) || parsedPaise < 10_000 || parsedPaise > 50_000_000) {
      setError("Rate must be a whole integer in paise between 10,000 (₹100) and 50,000,000 (₹5,00,000).");
      return;
    }

    setBusyKey(`${type}:${id}:rate`);
    setFeedback(null);
    setError(null);
    try {
      const updated = await updateAdminInventoryItemBff(
        type,
        id,
        type === "hotel"
          ? { pricePerNightPaise: parsedPaise }
          : { baseFarePaise: parsedPaise }
      );
      if (updated.type === "hotel") {
        setHotels((prev) =>
          prev.map((h) =>
            h.id === id ? (updated.item as AdminHotelInventoryDto) : h
          )
        );
      } else {
        setTransports((prev) =>
          prev.map((t) =>
            t.id === id ? (updated.item as AdminTransportInventoryDto) : t
          )
        );
      }
      setFeedback(
        `Updated rate for ${label} to ${formatInrFromPaise(parsedPaise)} (${parsedPaise} paise).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update rate.");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <AdminPortalShell
      title="Sandbox Inventory Controls"
      description="Toggle active availability and adjust integer-paise rates (*_paise) for sandbox hotels and intercity transport routes. Every edit writes an audit_logs entry."
    >
      <div className="space-y-5">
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
                placeholder="Search stay name, code, carrier, or destination..."
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter inventory type"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value as "all" | "hotel" | "transport");
                  setPage(1);
                }}
                className="rf-focus h-9 rounded-md border border-border-subtle bg-surface px-3 text-xs text-ink"
              >
                <option value="all">All Inventory</option>
                <option value="hotel">Stays Only</option>
                <option value="transport">Transport Only</option>
              </select>
              <Badge variant="neutral" className="tabular-nums">
                Stays {counts.hotelsActive}/{counts.hotelsTotal} · Routes{" "}
                {counts.transportsActive}/{counts.transportsTotal}
              </Badge>
            </div>
          </CardContent>
        </Card>

        {feedback ? (
          <div className="rounded-lg border border-brand/40 bg-brand-soft/30 px-4 py-2.5 text-xs font-medium text-ink">
            {feedback}
          </div>
        ) : null}

        {error ? (
          <ErrorState title="Inventory operation issue" message={error} />
        ) : null}

        {loading ? (
          <LoadingState title="Loading sandbox inventory..." />
        ) : (
          <div className="space-y-6">
            {hotels.length > 0 ? (
              <section className="space-y-3">
                <h2 className="font-display text-base font-bold text-ink">
                  Sandbox Hotels
                </h2>
                <div className="grid gap-3">
                  {hotels.map((h) => (
                    <Card key={h.id}>
                      <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-ink-muted">
                              {h.code}
                            </span>
                            <Badge variant={h.isActive ? "success" : "warning"}>
                              {h.isActive ? "ACTIVE" : "INACTIVE"}
                            </Badge>
                            <Badge variant="sage">{h.tier}</Badge>
                          </div>
                          <div className="text-sm font-semibold text-ink">
                            {h.name} · {h.destination.name} ({h.locality})
                          </div>
                          <div className="text-xs text-ink-muted tabular-nums">
                            Current nightly rate: {formatInrFromPaise(h.pricePerNightPaise)} (
                            {h.pricePerNightPaise} paise)
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Input
                            type="number"
                            aria-label={`Nightly rate paise for ${h.name}`}
                            value={rateDrafts[h.id] ?? String(h.pricePerNightPaise)}
                            onChange={(e) =>
                              setRateDrafts((prev) => ({
                                ...prev,
                                [h.id]: e.target.value,
                              }))
                            }
                            className="h-9 w-36 text-xs tabular-nums"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            isLoading={busyKey === `hotel:${h.id}:rate`}
                            onClick={() =>
                              void handleSaveRate(
                                "hotel",
                                h.id,
                                h.pricePerNightPaise,
                                h.name
                              )
                            }
                          >
                            Save Paise Rate
                          </Button>
                          <Button
                            type="button"
                            variant={h.isActive ? "ghost" : "primary"}
                            size="sm"
                            isLoading={busyKey === `hotel:${h.id}:toggle`}
                            onClick={() =>
                              void handleToggleActive(
                                "hotel",
                                h.id,
                                !h.isActive,
                                h.name
                              )
                            }
                          >
                            {h.isActive ? "Deactivate" : "Activate"}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            ) : null}

            {transports.length > 0 ? (
              <section className="space-y-3">
                <h2 className="font-display text-base font-bold text-ink">
                  Sandbox Transport Routes
                </h2>
                <div className="grid gap-3">
                  {transports.map((t) => (
                    <Card key={t.id}>
                      <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-ink-muted">
                              {t.code}
                            </span>
                            <Badge variant={t.isActive ? "success" : "warning"}>
                              {t.isActive ? "ACTIVE" : "INACTIVE"}
                            </Badge>
                            <Badge variant="sage">{t.mode}</Badge>
                          </div>
                          <div className="text-sm font-semibold text-ink">
                            {t.carrierName} · {t.originCity} →{" "}
                            {t.arrivalCity ?? t.destination.name}
                          </div>
                          <div className="text-xs text-ink-muted tabular-nums">
                            Base fare: {formatInrFromPaise(t.pricePerPersonPaise)} (
                            {t.pricePerPersonPaise} paise) · Departs {t.departureTime}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Input
                            type="number"
                            aria-label={`Base fare paise for ${t.code}`}
                            value={rateDrafts[t.id] ?? String(t.pricePerPersonPaise)}
                            onChange={(e) =>
                              setRateDrafts((prev) => ({
                                ...prev,
                                [t.id]: e.target.value,
                              }))
                            }
                            className="h-9 w-36 text-xs tabular-nums"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            isLoading={busyKey === `transport:${t.id}:rate`}
                            onClick={() =>
                              void handleSaveRate(
                                "transport",
                                t.id,
                                t.pricePerPersonPaise,
                                `${t.carrierName} ${t.code}`
                              )
                            }
                          >
                            Save Paise Rate
                          </Button>
                          <Button
                            type="button"
                            variant={t.isActive ? "ghost" : "primary"}
                            size="sm"
                            isLoading={busyKey === `transport:${t.id}:toggle`}
                            onClick={() =>
                              void handleToggleActive(
                                "transport",
                                t.id,
                                !t.isActive,
                                `${t.carrierName} ${t.code}`
                              )
                            }
                          >
                            {t.isActive ? "Deactivate" : "Activate"}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            ) : null}

            <div className="flex items-center justify-between pt-2 text-xs text-ink-muted">
              <span>Page {page}</span>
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
                  disabled={hotels.length < 12 && transports.length < 12}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminPortalShell>
  );
}
