"use client";

import * as React from "react";
import { Check, Cpu, RefreshCw, Send, Sparkles, X } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
} from "@/components/ui";
import type { CopilotPatchResponse, PlannerAiMeta } from "@/lib/planner-api";
import { cn } from "@/lib/utils";

export interface CopilotChatEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  aiMeta?: PlannerAiMeta;
}

export interface CopilotPlanDaySummary {
  dayNumber: number;
  stops: Array<{
    title: string;
    curatedSpotSlug?: string | null;
  }>;
}

export interface CopilotPanelProps {
  destinationName: string;
  days?: CopilotPlanDaySummary[];
  hasGeneratedPlan: boolean;
  busy: boolean;
  error: string | null;
  messages: CopilotChatEntry[];
  pendingProposal: Pick<
    CopilotPatchResponse,
    "summary" | "changeNotes" | "aiMeta"
  > | null;
  onSendInstruction: (instruction: string) => Promise<void>;
  onApplyProposal: () => void;
  onDismissProposal: () => void;
  onClearError: () => void;
}

const SKIP_STOP_RE = /^(?:arrive|check\s*out|leisure|flexible|return)/i;

function buildDynamicQuickPrompts(
  destinationName: string,
  days: CopilotPlanDaySummary[]
): string[] {
  const orderedStops = days.flatMap((d) =>
    d.stops
      .filter((s) => !SKIP_STOP_RE.test(s.title.trim()))
      .map((s) => ({
        dayNumber: d.dayNumber,
        title: s.title,
        hasSlug: Boolean(s.curatedSpotSlug),
      }))
  );

  const day2Stop =
    orderedStops.find((s) => s.dayNumber === 2 && s.hasSlug) ??
    orderedStops.find((s) => s.dayNumber === 2) ??
    orderedStops[0];

  const day1Stop =
    orderedStops.find(
      (s) => s.dayNumber === 1 && s.hasSlug && s.title !== day2Stop?.title
    ) ??
    orderedStops.find((s) => s.title !== day2Stop?.title) ??
    day2Stop;

  const relaxDay = days.some((d) => d.dayNumber === 2) ? 2 : 1;
  const addDay = days.some((d) => d.dayNumber === 2) ? 2 : 1;

  const pool: string[] = [];

  if (day2Stop) {
    pool.push(
      `Swap ${day2Stop.title} on Day ${day2Stop.dayNumber} with another local spot`
    );
  } else {
    pool.push(`Swap a sightseeing stop on Day ${relaxDay}`);
  }

  pool.push(`Add a local cafe or food stop to Day 1`);
  pool.push(`Make Day ${relaxDay} slower and more relaxed`);
  pool.push(`Focus on peaceful viewpoints & nature in ${destinationName}`);

  if (day1Stop) {
    pool.push(`Move ${day1Stop.title} to Evening`);
  }
  pool.push(`Add another curated highlight to Day ${addDay}`);
  pool.push(`Prioritize scenic cultural landmarks on Day ${relaxDay}`);
  pool.push(`Keep mornings light with fewer stops on Day ${relaxDay}`);

  // Deduplicate cleanly preserving insertion order
  return Array.from(new Set(pool));
}

/**
 * Interactive assistant panel that proposes day-by-day updates for user review.
 * Never alters active stops until the user clicks "Apply suggestion".
 */
export function CopilotPanel({
  destinationName,
  days = [],
  hasGeneratedPlan,
  busy,
  error,
  messages,
  pendingProposal,
  onSendInstruction,
  onApplyProposal,
  onDismissProposal,
  onClearError,
}: CopilotPanelProps) {
  const [input, setInput] = React.useState("");
  const [shuffleOffset, setShuffleOffset] = React.useState(0);
  const scrollFeedRef = React.useRef<HTMLDivElement | null>(null);

  const promptPool = React.useMemo(
    () => buildDynamicQuickPrompts(destinationName, days),
    [destinationName, days]
  );

  const visiblePrompts = React.useMemo(() => {
    if (promptPool.length <= 4) return promptPool;
    const rotated = promptPool.map(
      (_, i) => promptPool[(i + shuffleOffset) % promptPool.length]!
    );
    return rotated.slice(0, 4);
  }, [promptPool, shuffleOffset]);

  React.useEffect(() => {
    const container = scrollFeedRef.current;
    if (!container) return;
    container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
  }, [messages.length, pendingProposal, busy]);

  async function submitInstruction(text: string) {
    const trimmed = text.trim();
    if (!trimmed || busy || !hasGeneratedPlan) return;
    setInput("");
    await onSendInstruction(trimmed);
  }

  return (
    <Card className="flex flex-col">
      <CardHeader className="space-y-1.5 border-b border-border-subtle pb-4">
        <div className="flex items-center justify-between gap-2">
          <Badge variant="sage" icon={<Sparkles className="h-3.5 w-3.5" />}>
            Smart Suggestions
          </Badge>
          <span className="text-[11px] text-ink-muted">Review before applying</span>
        </div>
        <CardTitle className="text-lg">Refine your trip</CardTitle>
        <CardDescription>
          Ask to pace mornings gently, swap stops, or focus on different highlights in{" "}
          {destinationName}. Personal contact details are never shared.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {/* Dynamic Context-Aware Quick Prompts */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-ink-muted">
              Quick ideas for your plan
            </span>
            {promptPool.length > 4 ? (
              <button
                type="button"
                disabled={!hasGeneratedPlan || busy}
                onClick={() => setShuffleOffset((prev) => (prev + 2) % promptPool.length)}
                className="rf-focus inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-brand hover:bg-muted-surface disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Shuffle suggestions</span>
              </button>
            ) : null}
          </div>

          <div
            className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0 transition-opacity duration-200"
            aria-label="Quick trip adjustments"
          >
            {visiblePrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={!hasGeneratedPlan || busy}
                onClick={() => void submitInstruction(prompt)}
                className="rf-focus shrink-0 sm:shrink rounded-full border border-border-subtle bg-muted-surface px-3 py-1 text-[11px] font-medium text-ink transition-all duration-150 hover:border-border-strong hover:bg-surface disabled:opacity-50 cursor-pointer text-left"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation Feed */}
        <div
          ref={scrollFeedRef}
          aria-label="Trip refinement messages"
          className="max-h-64 space-y-2.5 overflow-y-auto scroll-smooth pr-1"
        >
          {messages.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border-subtle bg-muted-surface p-3.5 text-xs text-ink-muted leading-relaxed">
              {hasGeneratedPlan
                ? `Your ${destinationName} plan is ready. Tap a quick idea above or type a request — nothing changes until you confirm.`
                : "Create a day-by-day plan first to customize stops or adjust pacing."}
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  "rounded-lg px-3.5 py-2.5 text-xs leading-relaxed transition-opacity duration-200",
                  msg.role === "user"
                    ? "ml-6 bg-brand text-brand-fg"
                    : "mr-3 border border-border-subtle bg-muted-surface text-ink"
                )}
              >
                {msg.role === "assistant" && msg.aiMeta ? (
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <Badge
                      variant={
                        msg.aiMeta.provider !== "deterministic" ? "success" : "warning"
                      }
                      icon={
                        msg.aiMeta.provider !== "deterministic" ? (
                          <Sparkles className="h-3 w-3" />
                        ) : (
                          <Cpu className="h-3 w-3" />
                        )
                      }
                    >
                      {msg.aiMeta.provider !== "deterministic"
                        ? "Live AI Suggestion"
                        : "Catalog Suggestion"}
                    </Badge>
                  </div>
                ) : null}
                <p>{msg.text}</p>
              </div>
            ))
          )}
        </div>

        {/* Pending Approval Diff Preview */}
        {pendingProposal ? (
          <div
            role="region"
            aria-label="Suggested trip update pending your approval"
            className="rounded-lg border-2 border-brand/40 bg-sage/50 p-3.5 space-y-3 transition-all duration-200"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-terracotta">
                  Suggested Update · Review Changes
                </div>
                <p className="text-xs font-semibold text-ink">
                  {pendingProposal.summary}
                </p>
              </div>
              <Badge
                variant={
                  pendingProposal.aiMeta.provider !== "deterministic"
                    ? "success"
                    : "warning"
                }
              >
                {pendingProposal.aiMeta.provider !== "deterministic"
                  ? "Live AI"
                  : "Built-in Planner"}
              </Badge>
            </div>

            <ul className="space-y-1 text-[11px] text-ink-muted list-disc pl-4">
              {pendingProposal.changeNotes.map((note, idx) => (
                <li key={idx}>{note}</li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button type="button" variant="primary" size="sm" onClick={onApplyProposal}>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Apply suggestion</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onDismissProposal}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Keep current plan</span>
              </Button>
            </div>
          </div>
        ) : null}

        {error ? (
          <ErrorState
            variant="inline"
            title="Could not prepare that update"
            message={error}
            onRetry={onClearError}
          />
        ) : null}

        {/* Chat Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitInstruction(input);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={280}
            disabled={!hasGeneratedPlan || busy}
            placeholder={
              hasGeneratedPlan
                ? "Ask to adjust stops or daily pace..."
                : "Create a trip plan first..."
            }
            aria-label="Ask to refine your day-by-day plan"
            className="rf-focus h-10 flex-1 rounded-md border border-border-subtle bg-surface px-3 text-xs text-ink placeholder:text-ink-muted disabled:opacity-50"
          />
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={!hasGeneratedPlan || input.trim().length < 3}
            isLoading={busy}
            loadingText="Updating"
            aria-label="Send refinement request"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ask</span>
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
