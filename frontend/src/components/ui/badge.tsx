import * as React from "react";
import { cn } from "@/lib/utils";

export type BadgeVariant =
  | "sage"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "terracotta"
  | "neutral"
  | "outline";

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  sage: "bg-sage text-sage-fg border-transparent",
  info: "bg-info-bg text-info border-transparent",
  success: "bg-success-bg text-success border-transparent",
  warning: "bg-warning-bg text-warning border-transparent",
  danger: "bg-danger-bg text-danger border-transparent",
  terracotta: "bg-terracotta/15 text-terracotta border-transparent",
  neutral: "bg-muted-surface text-ink-muted border-border-subtle",
  outline: "bg-surface text-ink border-border-subtle",
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  icon?: React.ReactNode;
}

/** Semantic status & honesty badge pairing accessible contrast with explicit text labels. */
export function Badge({
  variant = "sage",
  icon,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight tracking-tight whitespace-nowrap tabular-nums",
        BADGE_CLASSES[variant],
        className
      )}
      {...props}
    >
      {icon ? (
        <span className="inline-flex shrink-0" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span>{children}</span>
    </span>
  );
}
