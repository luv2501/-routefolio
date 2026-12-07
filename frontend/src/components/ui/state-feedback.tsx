import * as React from "react";
import { AlertTriangle, Compass, Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export interface LoadingStateProps {
  title: string;
  description?: string;
  coldStartNotice?: boolean;
  className?: string;
}

/** Calm loading indicator supporting optional free-tier wake-up reassurance copy. */
export function LoadingState({
  title,
  description,
  coldStartNotice = false,
  className,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "rounded-lg border border-border-subtle bg-surface p-5 space-y-3",
        className
      )}
    >
      <div className="flex items-start gap-3">
        <Loader2
          className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-brand"
          aria-hidden="true"
        />
        <div className="space-y-1 min-w-0">
          <p className="text-sm font-semibold text-ink">{title}</p>
          {description ? (
            <p className="text-xs leading-relaxed text-ink-muted">{description}</p>
          ) : null}
        </div>
      </div>

      {coldStartNotice ? (
        <div className="rounded-md border border-border-subtle bg-muted-surface px-3 py-2 text-xs text-ink-muted">
          Preparing your trip planner (this can take up to a minute when waking up). Your
          details are safe.
        </div>
      ) : null}
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

/** Calm zero-data state guiding travelers toward the next clear step. */
export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "rounded-lg border border-border-subtle bg-surface p-6 text-center space-y-3",
        className
      )}
    >
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-sage text-sage-fg">
        {icon ?? <Compass className="h-5 w-5" aria-hidden="true" />}
      </div>
      <div className="mx-auto max-w-sm space-y-1">
        <h3 className="font-display text-base font-bold text-ink">{title}</h3>
        <p className="text-xs leading-relaxed text-ink-muted">{description}</p>
      </div>
      {action ? <div className="pt-1 flex justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  variant?: "card" | "inline";
  onRetry?: () => void;
  retryLabel?: string;
  fallbackNote?: string;
  action?: React.ReactNode;
  className?: string;
}

/** Accessible error presentation paired with retry and graceful-fallback guidance. */
export function ErrorState({
  title = "Something didn't go through",
  message,
  variant = "card",
  onRetry,
  retryLabel = "Try again",
  fallbackNote,
  action,
  className,
}: ErrorStateProps) {
  if (variant === "inline") {
    return (
      <div
        role="alert"
        className={cn(
          "flex items-start gap-2.5 rounded-md border border-danger/35 bg-danger-bg px-3.5 py-2.5 text-xs text-danger",
          className
        )}
      >
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="flex-1 space-y-1 min-w-0">
          <p className="font-semibold">{title}</p>
          <p className="leading-relaxed opacity-95">{message}</p>
        </div>
        {onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry} className="shrink-0">
            {retryLabel}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div
      role="alert"
      className={cn(
        "rounded-lg border border-danger/50 bg-surface p-5 space-y-3",
        className
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-danger-bg text-danger">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="space-y-1 min-w-0">
          <h3 className="text-sm font-semibold text-danger">{title}</h3>
          <p className="text-xs leading-relaxed text-ink-muted">{message}</p>
        </div>
      </div>

      {fallbackNote ? (
        <div className="rounded-md border border-border-subtle bg-muted-surface px-3 py-2 text-xs text-ink-muted">
          {fallbackNote}
        </div>
      ) : null}

      {onRetry || action ? (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {onRetry ? (
            <Button variant="outline" size="sm" onClick={onRetry}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{retryLabel}</span>
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}
