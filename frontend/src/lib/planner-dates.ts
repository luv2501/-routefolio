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
