"use client";

import * as React from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  fetchDestinationBySlug,
  fetchSavedDestinations,
  saveDestinationBff,
  unsaveDestinationBff,
  type DestinationListItem,
} from "@/lib/destinations-api";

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

function writeLocalShortlist(next: string[]) {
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

// Shared reactive store for authenticated actor saved items across sibling components
interface AccountSavedState {
  actorId: string | null;
  items: DestinationListItem[];
  loading: boolean;
  error: string | null;
}

let accountState: AccountSavedState = {
  actorId: null,
  items: [],
  loading: false,
  error: null,
};
const accountListeners = new Set<() => void>();
let inFlightLoad: Promise<void> | null = null;
let loadedForActorId: string | null = null;

function notifyAccountListeners() {
  for (const fn of accountListeners) fn();
}

function subscribeAccountStore(listener: () => void): () => void {
  accountListeners.add(listener);
  return () => {
    accountListeners.delete(listener);
  };
}

function getAccountSnapshot(): AccountSavedState {
  return accountState;
}

async function loadAccountSaved(actorId: string, force = false): Promise<void> {
  if (!force && loadedForActorId === actorId && !accountState.error) return;
  if (!force && inFlightLoad && accountState.actorId === actorId) return inFlightLoad;

  accountState = {
    ...accountState,
    actorId,
    loading: true,
    error: null,
  };
  notifyAccountListeners();

  const run = (async () => {
    try {
      const res = await fetchSavedDestinations();
      loadedForActorId = actorId;
      accountState = {
        actorId,
        items: res.items,
        loading: false,
        error: null,
      };
    } catch (err) {
      accountState = {
        actorId,
        items: accountState.actorId === actorId ? accountState.items : [],
        loading: false,
        error:
          err instanceof Error ? err.message : "Could not load your saved destinations.",
      };
    } finally {
      inFlightLoad = null;
      notifyAccountListeners();
    }
  })();

  inFlightLoad = run;
  return run;
}

function resetAccountSaved() {
  if (
    accountState.actorId === null &&
    accountState.items.length === 0 &&
    !accountState.loading
  ) {
    return;
  }
  loadedForActorId = null;
  inFlightLoad = null;
  accountState = {
    actorId: null,
    items: [],
    loading: false,
    error: null,
  };
  notifyAccountListeners();
}

export function usePreviewShortlist() {
  const { user, isLoading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const isSynced = Boolean(!authLoading && userId);

  const localSlugs = React.useSyncExternalStore(
    subscribeShortlist,
    readShortlistSnapshot,
    () => EMPTY_LIST
  );
  const syncedState = React.useSyncExternalStore(
    subscribeAccountStore,
    getAccountSnapshot,
    getAccountSnapshot
  );

  React.useEffect(() => {
    if (authLoading) return;
    if (userId) {
      void loadAccountSaved(userId);
    } else {
      resetAccountSaved();
    }
  }, [authLoading, userId]);

  const savedSlugs = React.useMemo(() => {
    if (isSynced) {
      return syncedState.items.map((item) => item.slug);
    }
    return localSlugs;
  }, [isSynced, syncedState.items, localSlugs]);

  const refreshSaved = React.useCallback(async () => {
    if (userId) {
      await loadAccountSaved(userId, true);
    }
  }, [userId]);

  const toggleSaved = React.useCallback(
    async (slug: string, destinationId?: string, itemPreview?: DestinationListItem) => {
      if (!userId) {
        const current = readShortlistSnapshot();
        if (current.includes(slug)) {
          writeLocalShortlist(current.filter((item) => item !== slug));
        } else {
          writeLocalShortlist([...current, slug]);
        }
        return;
      }

      const existing = accountState.items.find((d) => d.slug === slug);
      let resolvedId = destinationId ?? existing?.id;
      let resolvedItem = itemPreview ?? existing;

      if (!resolvedId) {
        const fetched = await fetchDestinationBySlug(slug);
        resolvedId = fetched.id;
        resolvedItem = fetched;
      }

      const wasSaved = Boolean(existing);
      const prevItems = accountState.items;

      if (wasSaved) {
        accountState = {
          ...accountState,
          error: null,
          items: prevItems.filter((d) => d.slug !== slug),
        };
        notifyAccountListeners();
        try {
          await unsaveDestinationBff(resolvedId);
        } catch (err) {
          accountState = {
            ...accountState,
            items: prevItems,
            error: err instanceof Error ? err.message : "Could not update saved places.",
          };
          notifyAccountListeners();
        }
      } else {
        accountState = {
          ...accountState,
          error: null,
          items: resolvedItem ? [resolvedItem, ...prevItems] : prevItems,
        };
        notifyAccountListeners();
        try {
          await saveDestinationBff(resolvedId);
          if (!resolvedItem) {
            await loadAccountSaved(userId, true);
          }
        } catch (err) {
          accountState = {
            ...accountState,
            items: prevItems,
            error:
              err instanceof Error ? err.message : "Could not save this destination.",
          };
          notifyAccountListeners();
        }
      }
    },
    [userId]
  );

  const clearSaved = React.useCallback(async () => {
    if (!userId) {
      writeLocalShortlist([]);
      return;
    }
    const currentItems = [...accountState.items];
    accountState = { ...accountState, items: [], error: null };
    notifyAccountListeners();
    try {
      await Promise.all(currentItems.map((item) => unsaveDestinationBff(item.id)));
    } catch {
      await loadAccountSaved(userId, true);
    }
  }, [userId]);

  return {
    savedSlugs,
    savedItems: isSynced ? syncedState.items : ([] as DestinationListItem[]),
    isSynced,
    isLoadingSaved: isSynced ? syncedState.loading : false,
    savedError: isSynced ? syncedState.error : null,
    toggleSaved,
    clearSaved,
    refreshSaved,
  };
}
