"use client";

import { Cpu, ShieldCheck, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui";
import type { PlannerAiMeta, PlannerStatusDto } from "@/lib/planner-api";

export interface AiStatusBannerProps {
  aiMeta: PlannerAiMeta | null;
  status: PlannerStatusDto | null;
}

function formatFriendlyFallbackCopy(reason: string | null): string {
  switch (reason) {
    case "PROVIDER_QUOTA_EXHAUSTED":
    case "ACTOR_RPM_EXCEEDED":
    case "ACTOR_DAILY_EXCEEDED":
    case "GLOBAL_RPM_EXCEEDED":
    case "GLOBAL_DAILY_EXCEEDED":
      return "Live AI requests reached a temporary limit — showing verified catalog recommendations and pacing.";
    case "PROVIDER_TIMEOUT":
      return "Live AI took too long to respond — using our fast built-in Indian catalog planner instead.";
    case "PII_GUARD_BLOCKED":
      return "Personal contact details were kept private, so we prepared suggestions using our offline planner.";
    default:
      return "Using Routefolio's built-in Indian travel catalog and sample stays — no live AI connection required.";
  }
}

/**
 * Displays transparent, jargon-free travel engine and privacy disclosures
 * distinguishing live AI suggestions from Routefolio's built-in catalog planner.
 */
export function AiStatusBanner({ aiMeta, status }: AiStatusBannerProps) {
  const isLiveGemini = aiMeta?.provider === "gemini";
  const isBuiltInFallback =
    aiMeta?.provider === "deterministic" ||
    (aiMeta === null && status !== null && !status.geminiConfigured);

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-border-subtle bg-muted-surface px-4 py-2.5 text-xs"
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        {isLiveGemini ? (
          <Badge variant="success" icon={<Sparkles className="h-3.5 w-3.5" />}>
            AI Assistant Active
          </Badge>
        ) : isBuiltInFallback ? (
          <Badge variant="warning" icon={<Cpu className="h-3.5 w-3.5" />}>
            Smart Catalog Planner
          </Badge>
        ) : (
          <Badge variant="sage" icon={<Sparkles className="h-3.5 w-3.5" />}>
            Smart Trip Assistant Ready
          </Badge>
        )}

        <span className="text-ink-muted truncate">
          {aiMeta
            ? isLiveGemini
              ? `Tailored suggestions verified against curated Indian places${aiMeta.cached ? " · loaded quickly from saved cache" : ""}`
              : formatFriendlyFallbackCopy(aiMeta.degradedReason)
            : "Curated Indian destinations, transparent sample budgets, and customizable day-by-day plans."}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Badge variant="neutral" icon={<ShieldCheck className="h-3 w-3" />}>
          {aiMeta?.consentApplied
            ? "Travel Preferences Applied"
            : "No Personal Info Shared"}
        </Badge>
      </div>
    </div>
  );
}
