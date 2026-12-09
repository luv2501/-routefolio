"use client";

import { Building2, Info, TrainFront } from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import { formatInrFromPaise } from "@/lib/auth/types";
import type { BudgetEstimateBreakdown } from "@/lib/planner-api";

export interface BudgetBreakdownCardProps {
  estimate: BudgetEstimateBreakdown;
  targetBudgetPaise?: number | null;
}

function originMatchLabel(originMatch: BudgetEstimateBreakdown["originMatch"]): string {
  switch (originMatch) {
    case "exact_origin":
      return "Direct corridor benchmark";
    case "nearest_hub_fallback":
      return "Via nearest regional transit hub";
    case "catalog_benchmark":
    default:
      return "Catalog hub benchmark";
  }
}

/**
 * Displays integer-paise Stay + Intercity Transit breakdown with explicit
 * sandbox inventory labels and scope exclusions (excludes meals and local fees).
 */
export function BudgetBreakdownCard({
  estimate,
  targetBudgetPaise,
}: BudgetBreakdownCardProps) {
  const hasTarget = typeof targetBudgetPaise === "number" && targetBudgetPaise > 0;
  const deltaPaise = hasTarget ? targetBudgetPaise - estimate.estStayTravelPaise : 0;
  const withinBudget = deltaPaise >= 0;

  return (
    <Card>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant="warning" icon={<Info className="h-3.5 w-3.5" />}>
            Sample Sandbox Estimate · ₹0 Real Charges
          </Badge>
          {hasTarget ? (
            <Badge
              variant={withinBudget ? "success" : "warning"}
              className="tabular-nums"
            >
              {withinBudget
                ? `${formatInrFromPaise(deltaPaise)} within budget`
                : `${formatInrFromPaise(Math.abs(deltaPaise))} above budget`}
            </Badge>
          ) : null}
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <CardTitle className="text-lg">
              Estimated Stay &amp; Intercity Travel
            </CardTitle>
            <CardDescription className="tabular-nums">
              {estimate.nights} night{estimate.nights === 1 ? "" : "s"} ·{" "}
              {estimate.travelersCount} traveler{estimate.travelersCount === 1 ? "" : "s"}{" "}
              · {estimate.rooms} room{estimate.rooms === 1 ? "" : "s"}
            </CardDescription>
          </div>
          <div className="text-right">
            <div className="font-display text-2xl font-bold text-ink tabular-nums">
              {formatInrFromPaise(estimate.estStayTravelPaise)}
            </div>
            <div className="text-[11px] text-ink-muted tabular-nums">
              Approx. {formatInrFromPaise(estimate.perPersonPaise)} / person
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-border-subtle bg-muted-surface p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Building2 className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                Accommodation ({estimate.stayTier.toLowerCase()})
              </span>
              <Badge variant="neutral">Sandbox</Badge>
            </div>
            <p className="text-xs font-medium text-ink line-clamp-1">
              {estimate.sampleHotel.name}
            </p>
            <div className="flex items-center justify-between text-[11px] text-ink-muted tabular-nums">
              <span>
                {formatInrFromPaise(estimate.sampleHotel.pricePerNightPaise)}/night ×{" "}
                {estimate.nights}n × {estimate.rooms}r
              </span>
              <span className="font-semibold text-ink">
                {formatInrFromPaise(estimate.staySubtotalPaise)}
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-border-subtle bg-muted-surface p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                <TrainFront className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                Intercity {estimate.sampleTransport.mode.toLowerCase()} (round-trip)
              </span>
              <Badge variant="neutral">Sandbox</Badge>
            </div>
            <p className="text-xs font-medium text-ink line-clamp-1">
              {estimate.sampleTransport.carrierName} · from{" "}
              {estimate.sampleTransport.originCity}
            </p>
            <div className="flex items-center justify-between text-[11px] text-ink-muted tabular-nums">
              <span>
                {originMatchLabel(estimate.originMatch)} × {estimate.travelersCount}
              </span>
              <span className="font-semibold text-ink">
                {formatInrFromPaise(estimate.transportSubtotalPaise)}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-md border border-border-subtle bg-surface px-3.5 py-2.5 text-[11px] text-ink-muted">
          <span className="font-semibold text-ink">Scope note:</span> Covers estimated
          stay and intercity travel only. Excludes{" "}
          {estimate.exclusions.map((item) => item.toLowerCase()).join(", ")}.
        </div>
      </CardContent>
    </Card>
  );
}
