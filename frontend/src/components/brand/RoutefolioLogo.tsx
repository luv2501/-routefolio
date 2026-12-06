import React from "react";

interface RoutefolioLogoProps {
  showWordmark?: boolean;
  markClassName?: string;
  wordmarkClassName?: string;
}

export function RoutefolioLogo({
  showWordmark = true,
  markClassName = "h-7 w-7",
  wordmarkClassName = "font-display text-2xl font-bold tracking-tight",
}: RoutefolioLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 text-ink">
      <svg className={`${markClassName} shrink-0`} viewBox="0 0 80 80" aria-hidden="true">
        <path
          d="M8 63 L23 17 Q64 5 64 28 Q64 47 23 42 Q42 45 53 61 Q60 70 72 53"
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="73" cy="44" r="4" fill="currentColor" />
      </svg>
      {showWordmark ? <span className={wordmarkClassName}>Routefolio.</span> : null}
    </span>
  );
}
