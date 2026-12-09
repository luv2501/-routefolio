"use client";

import * as React from "react";

export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Formats a local calendar Date as YYYY-MM-DD without UTC timezone drift. */
export function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysIso(baseIso: string, days: number): string {
  if (!ISO_DATE_RE.test(baseIso)) return "";
  const [yStr, mStr, dStr] = baseIso.split("-");
  const date = new Date(Number(yStr), Number(mStr) - 1, Number(dStr));
  date.setDate(date.getDate() + days);
  return toLocalIsoDate(date);
}

/** Formats an ISO date (`YYYY-MM-DD`) cleanly as e.g. `22 Dec 2026`. */
export function formatNaturalDate(isoDate: string): string {
  if (!ISO_DATE_RE.test(isoDate)) return isoDate;
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Formats an inclusive date range cleanly, e.g. `22–25 Dec 2026`. */
export function formatNaturalDateRange(startIso: string, endIso: string): string {
  if (!ISO_DATE_RE.test(startIso) || !ISO_DATE_RE.test(endIso)) {
    return `${startIso} – ${endIso}`;
  }
  const start = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${endIso}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startIso} – ${endIso}`;
  }
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const sameMonth = sameYear && start.getUTCMonth() === end.getUTCMonth();

  if (sameMonth) {
    const monthYear = end.toLocaleDateString("en-IN", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    return `${start.getUTCDate()}–${end.getUTCDate()} ${monthYear}`;
  }
  if (sameYear) {
    const startLabel = start.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
    const endLabel = end.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    return `${startLabel} – ${endLabel}`;
  }
  return `${formatNaturalDate(startIso)} – ${formatNaturalDate(endIso)}`;
}

let cachedTodayIso: string | null = null;

function subscribeNoop(): () => void {
  return () => {};
}

function getClientTodayIso(): string {
  const current = toLocalIsoDate(new Date());
  if (cachedTodayIso !== current) {
    cachedTodayIso = current;
  }
  return cachedTodayIso;
}

/**
 * Returns local today's ISO date (`YYYY-MM-DD`) cleanly on the browser while
 * keeping SSR deterministic (`""`) for Next.js Cache Components.
 */
export function useTodayIso(): string {
  return React.useSyncExternalStore(subscribeNoop, getClientTodayIso, () => "");
}
