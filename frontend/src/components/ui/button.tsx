import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type ButtonVariant =
  "primary" | "secondary" | "accent" | "outline" | "ghost" | "danger" | "google";

export type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends React.ComponentProps<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  loadingText?: string;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-brand text-brand-fg border border-transparent hover:bg-brand-hover",
  secondary: "bg-sage text-sage-fg border border-transparent hover:border-border-strong",
  accent: "bg-terracotta text-terracotta-fg border border-transparent hover:opacity-90",
  outline:
    "bg-surface text-ink border border-border-subtle hover:border-border-strong hover:bg-muted-surface",
  ghost:
    "bg-transparent text-ink-muted border border-transparent hover:bg-muted-surface hover:text-ink",
  danger: "bg-danger text-white border border-transparent hover:opacity-90",
  google:
    "bg-[var(--gsi-bg)] text-[var(--gsi-fg)] border border-[var(--gsi-border)] hover:bg-[var(--gsi-bg-hover)]",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-11 px-5 text-sm gap-2",
  icon: "h-9 w-9 p-0",
};

export function buttonClasses({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}) {
  return cn(
    "rf-focus inline-flex items-center justify-center rounded-md font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed select-none",
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className
  );
}

/** Accessible action button adhering to Deccan Forest & Limestone contrast tokens. */
export function Button({
  variant = "primary",
  size = "md",
  isLoading = false,
  loadingText,
  disabled,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      className={buttonClasses({ variant, size, className })}
      {...props}
    >
      {isLoading ? (
        <>
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
          <span>{loadingText ?? children}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
