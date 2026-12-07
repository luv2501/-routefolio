"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Skeleton,
  buttonClasses,
} from "@/components/ui";
import type { UserRole } from "@/lib/auth/types";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  disallowDemo?: boolean;
}

export function ProtectedRoute({
  children,
  allowedRoles,
  disallowDemo = false,
}: ProtectedRouteProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, error, refreshAuth, logout } = useAuth();

  useEffect(() => {
    if (!isLoading && !user && !error) {
      const returnTo = encodeURIComponent(pathname || "/plan");
      router.replace(`/login?returnTo=${returnTo}`);
    }
  }, [isLoading, user, error, pathname, router]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-4">
        <Card className="p-6 sm:p-8 space-y-4">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-24 w-full" />
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <ErrorState
          title="Could not check your session"
          message={error}
          onRetry={() => void refreshAuth()}
          action={
            <Link
              href={`/login?returnTo=${encodeURIComponent(pathname || "/plan")}`}
              className={buttonClasses({ variant: "primary", size: "sm" })}
            >
              Go to Sign In
            </Link>
          }
        />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <p className="text-sm text-ink-muted">Redirecting to sign in...</p>
      </div>
    );
  }

  const demoBlocked = disallowDemo && (user.isDemo || user.role === "DEMO_USER");
  const roleBlocked = allowedRoles && !allowedRoles.includes(user.role);

  if (demoBlocked || roleBlocked) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <Card className="p-7 sm:p-8 space-y-4">
          <Badge variant="danger">403 · Access Restricted</Badge>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            You do not have permission to open this workspace.
          </h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            {demoBlocked
              ? "You are currently signed in with an isolated Demo account. Sign in with an authorized Google account to access this route."
              : `Your current role (${user.role}) is restricted from accessing ${pathname}.`}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/plan"
              className={buttonClasses({ variant: "primary", size: "md" })}
            >
              Back to Workspace
            </Link>
            <Button
              variant="outline"
              onClick={() =>
                void logout(`/login?returnTo=${encodeURIComponent(pathname || "/plan")}`)
              }
            >
              Switch account
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
