import * as React from "react";
import { cn } from "@/lib/utils";

export type CardVariant = "default" | "muted" | "interactive" | "danger";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
}

const CARD_VARIANTS: Record<CardVariant, string> = {
  default: "bg-surface border border-border-subtle",
  muted: "bg-muted-surface border border-border-subtle",
  interactive:
    "bg-surface border border-border-subtle transition-colors duration-200 hover:border-border-strong",
  danger: "bg-surface border border-danger/60",
};

/** Editorial card surface bounded by 1px borders and calm spacing. */
export function Card({ variant = "default", className, ...props }: CardProps) {
  return (
    <div
      className={cn("rounded-lg text-ink min-w-0", CARD_VARIANTS[variant], className)}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col space-y-1.5 p-5", className)} {...props} />;
}

export function CardTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn(
        "font-display text-lg font-bold tracking-tight leading-snug text-ink",
        className
      )}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn("text-xs leading-relaxed text-ink-muted", className)} {...props} />
  );
}

export function CardContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-5 pt-0", className)} {...props} />;
}

export function CardFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 border-t border-border-subtle px-5 py-3.5 text-xs",
        className
      )}
      {...props}
    />
  );
}

export function Eyebrow({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("rf-eyebrow", className)} {...props} />;
}
