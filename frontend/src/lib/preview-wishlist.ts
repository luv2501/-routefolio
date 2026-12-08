"use client";

import * as React from "react";

const STORAGE_KEY = "rf_preview_shortlist";
const CHANGE_EVENT = "rf-shortlist-change";
const EMPTY_LIST: string[] = [];

let cachedRaw: string | null = null;
let cachedParsed: string[] = EMPTY_LIST;

function readShortlistSnapshot(): string[] {
  if (typeof window === "undefined") return EMPTY_LIST;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedParsed;
    cachedRaw = raw;
    if (!raw) {
      cachedParsed = EMPTY_LIST;
      return cachedParsed;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      cachedParsed = parsed.filter((x): x is string => typeof x === "string");
      return cachedParsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return EMPTY_LIST;
}

function subscribeShortlist(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === STORAGE_KEY) onStoreChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, onStoreChange);
  };
}

function writeShortlist(next: string[]) {
  const unique = [...new Set(next)];
  const serialized = JSON.stringify(unique);
  cachedRaw = serialized;
  cachedParsed = unique;
  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // Ignore storage quota / privacy errors
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function usePreviewShortlist() {
  const savedSlugs = React.useSyncExternalStore(
    subscribeShortlist,
    readShortlistSnapshot,
    () => EMPTY_LIST
  );

  const toggleSaved = React.useCallback((slug: string) => {
    const current = readShortlistSnapshot();
    if (current.includes(slug)) {
      writeShortlist(current.filter((item) => item !== slug));
    } else {
      writeShortlist([...current, slug]);
    }
  }, []);

  const clearSaved = React.useCallback(() => {
    writeShortlist([]);
  }, []);

  return { savedSlugs, toggleSaved, clearSaved };
}
