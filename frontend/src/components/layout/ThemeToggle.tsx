"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const THEME_STORAGE_KEY = "rf_theme";
const THEME_EVENT = "rf-theme-change";

function getClientDarkMode(): boolean {
  if (typeof document === "undefined") return false;
  const root = document.documentElement;
  if (root.classList.contains("dark")) return true;
  if (root.classList.contains("light")) return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function subscribeTheme(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  window.addEventListener(THEME_EVENT, onStoreChange);
  media.addEventListener("change", onStoreChange);
  return () => {
    window.removeEventListener(THEME_EVENT, onStoreChange);
    media.removeEventListener("change", onStoreChange);
  };
}

export interface ThemeToggleProps {
  compactOnMobile?: boolean;
  iconOnly?: boolean;
  className?: string;
}

export function ThemeToggle({
  compactOnMobile = false,
  iconOnly = false,
  className,
}: ThemeToggleProps) {
  const isDark = useSyncExternalStore(subscribeTheme, getClientDarkMode, () => false);
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";

  function handleToggle() {
    const nextDark = !isDark;
    const root = document.documentElement;
    root.classList.remove("dark", "light");
    root.classList.add(nextDark ? "dark" : "light");
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextDark ? "dark" : "light");
    } catch {
      // Ignore storage quota / privacy mode failures
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  const button = (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={label}
      title={iconOnly ? undefined : label}
      className={cn(
        "rf-focus inline-flex h-9 items-center justify-center rounded-md border border-border-subtle bg-surface text-xs font-medium text-ink transition-colors duration-150 hover:border-border-strong hover:bg-muted-surface cursor-pointer",
        iconOnly
          ? "w-9 shrink-0"
          : compactOnMobile
            ? "w-9 gap-1.5 sm:w-auto sm:px-3"
            : "gap-1.5 px-3",
        className
      )}
    >
      {isDark ? (
        <Sun
          className={cn("shrink-0", iconOnly ? "h-4 w-4" : "h-3.5 w-3.5")}
          aria-hidden="true"
        />
      ) : (
        <Moon
          className={cn("shrink-0", iconOnly ? "h-4 w-4" : "h-3.5 w-3.5")}
          aria-hidden="true"
        />
      )}
      {iconOnly ? null : (
        <span className={compactOnMobile ? "hidden sm:inline" : "inline"}>
          {isDark ? "Light mode" : "Dark mode"}
        </span>
      )}
    </button>
  );

  if (iconOnly) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side="bottom">{label}</TooltipContent>
      </Tooltip>
    );
  }

  return button;
}
