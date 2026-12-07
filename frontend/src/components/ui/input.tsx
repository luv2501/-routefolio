import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.ComponentProps<"input"> {
  hasError?: boolean;
  leadingIcon?: React.ReactNode;
  prefixAddon?: React.ReactNode;
  trailingAddon?: React.ReactNode;
  containerClassName?: string;
}

/** Single-line text input with crisp 1px border and optional icon or prefix addon. */
export function Input({
  hasError = false,
  leadingIcon,
  prefixAddon,
  trailingAddon,
  containerClassName,
  className,
  disabled,
  ...props
}: InputProps) {
  return (
    <div
      className={cn(
        "flex h-10 w-full items-center overflow-hidden rounded-md border bg-surface text-sm text-ink transition-colors duration-150",
        hasError
          ? "border-danger focus-within:border-danger"
          : "border-border-subtle hover:border-border-strong focus-within:border-brand",
        disabled && "bg-muted-surface opacity-60 cursor-not-allowed",
        containerClassName
      )}
    >
      {prefixAddon ? (
        <span className="flex h-full items-center border-r border-border-subtle bg-muted-surface px-3 text-xs font-semibold text-ink-muted tabular-nums shrink-0">
          {prefixAddon}
        </span>
      ) : null}
      {leadingIcon ? (
        <span className="pl-3 text-ink-muted shrink-0" aria-hidden="true">
          {leadingIcon}
        </span>
      ) : null}
      <input
        disabled={disabled}
        aria-invalid={hasError || undefined}
        className={cn(
          "h-full w-full min-w-0 bg-transparent px-3 text-sm text-ink placeholder:text-ink-muted/75 outline-none disabled:cursor-not-allowed",
          Boolean(leadingIcon) && "pl-2",
          className
        )}
        {...props}
      />
      {trailingAddon ? (
        <span className="pr-3 text-ink-muted shrink-0">{trailingAddon}</span>
      ) : null}
    </div>
  );
}

export interface TextareaProps extends React.ComponentProps<"textarea"> {
  hasError?: boolean;
}

/** Multi-line editorial text input with consistent subtle border and focus highlight. */
export function Textarea({
  hasError = false,
  className,
  disabled,
  ...props
}: TextareaProps) {
  return (
    <textarea
      disabled={disabled}
      aria-invalid={hasError || undefined}
      className={cn(
        "min-h-[92px] w-full rounded-md border bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-ink-muted/75 outline-none transition-colors duration-150",
        hasError
          ? "border-danger focus:border-danger"
          : "border-border-subtle hover:border-border-strong focus:border-brand",
        disabled && "bg-muted-surface opacity-60 cursor-not-allowed",
        className
      )}
      {...props}
    />
  );
}

export interface FieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}

/** Accessible labeled form field wrapper with optional hint and inline error copy. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  className,
  children,
}: FieldProps) {
  return (
    <div className={cn("space-y-1.5 min-w-0", className)}>
      <label htmlFor={htmlFor} className="block text-xs font-semibold text-ink-muted">
        {label}
        {required ? (
          <span className="ml-0.5 text-terracotta" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11px] leading-relaxed text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
}
