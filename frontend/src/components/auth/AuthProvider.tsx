"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { bffFetch } from "@/lib/api-client";
import {
  type ActorProfileResponse,
  type AuthSession,
  type AuthUser,
  readApiError,
} from "@/lib/auth/types";

interface AuthContextValue {
  user: AuthUser | null;
  session: AuthSession | null;
  isLoading: boolean;
  error: string | null;
  refreshAuth: () => Promise<AuthUser | null>;
  rotateSession: () => Promise<{ ok: boolean; expiresAt?: string; error?: string }>;
  logout: (redirectTo?: string) => Promise<void>;
  deleteAccount: () => Promise<{ ok: boolean; error?: string }>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshAuth = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const res = await bffFetch("/auth/me", { method: "GET" });
      if (res.status === 401) {
        setUser(null);
        setSession(null);
        setError(null);
        return null;
      }
      if (!res.ok) {
        const detail = await readApiError(res, "Unable to verify active session.");
        setUser(null);
        setSession(null);
        setError(detail.message);
        return null;
      }
      const data = (await res.json()) as ActorProfileResponse;
      setUser(data.user);
      setSession(data.session);
      setError(null);
      return data.user;
    } catch {
      setError("Could not reach the authentication service.");
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function hydrateAuth() {
      try {
        const res = await bffFetch("/auth/me", { method: "GET" });
        if (!active) return;
        if (res.status === 401) {
          setUser(null);
          setSession(null);
          setError(null);
          return;
        }
        if (!res.ok) {
          const detail = await readApiError(res, "Unable to verify active session.");
          setUser(null);
          setSession(null);
          setError(detail.message);
          return;
        }
        const data = (await res.json()) as ActorProfileResponse;
        setUser(data.user);
        setSession(data.session);
        setError(null);
      } catch {
        if (active) setError("Could not reach the authentication service.");
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void hydrateAuth();
    return () => {
      active = false;
    };
  }, []);

  const rotateSession = useCallback(async () => {
    try {
      const res = await bffFetch("/auth/rotate", { method: "POST" });
      if (!res.ok) {
        const detail = await readApiError(res, "Unable to rotate session.");
        return { ok: false, error: detail.message };
      }
      const payload = (await res.json()) as { rotated: boolean; expiresAt: string };
      await refreshAuth();
      return { ok: true, expiresAt: payload.expiresAt };
    } catch {
      return { ok: false, error: "Network error while rotating session." };
    }
  }, [refreshAuth]);

  const logout = useCallback(
    async (redirectTo = "/login") => {
      try {
        await bffFetch("/auth/logout", { method: "POST" });
      } finally {
        setUser(null);
        setSession(null);
        setError(null);
        router.replace(redirectTo);
      }
    },
    [router]
  );

  const deleteAccount = useCallback(async () => {
    try {
      const res = await bffFetch("/auth/account", { method: "DELETE" });
      if (!res.ok) {
        const detail = await readApiError(res, "Unable to delete account.");
        return { ok: false, error: detail.message };
      }
      setUser(null);
      setSession(null);
      setError(null);
      router.replace("/login");
      return { ok: true };
    } catch {
      return { ok: false, error: "Network error while deleting account." };
    }
  }, [router]);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      isLoading,
      error,
      refreshAuth,
      rotateSession,
      logout,
      deleteAccount,
      clearError,
    }),
    [
      user,
      session,
      isLoading,
      error,
      refreshAuth,
      rotateSession,
      logout,
      deleteAccount,
      clearError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return ctx;
}
