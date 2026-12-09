import { env } from "../../config/env.js";
import { logger } from "../../shared/logger.js";
import {
  containsPiiSignals,
  scrubPiiText,
  type WhitelistedBudgetMatchPromptContext,
  type WhitelistedCopilotPromptContext,
  type WhitelistedGeneratePlanPromptContext,
} from "./aiPrivacy.js";
import {
  aiBudgetRecommendationOutputSchema,
  aiCopilotPatchOutputSchema,
  aiDestinationPlanOutputSchema,
  type AiBudgetRecommendationOutput,
  type AiCopilotPatchOutput,
  type AiDestinationPlanOutput,
} from "./planner.schema.js";

export type AiFailureCode =
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_QUOTA_EXHAUSTED"
  | "PROVIDER_TIMEOUT"
  | "INVALID_OUTPUT"
  | "PII_GUARD_BLOCKED";

export class AiProviderError extends Error {
  readonly code: AiFailureCode;

  constructor(code: AiFailureCode, message: string) {
    super(message);
    this.name = "AiProviderError";
    this.code = code;
  }
}

export interface PlannerAiProvider {
  readonly name: "gemini" | "deterministic";
  readonly model: string;
  isConfigured(): boolean;
  recommendBudgetDestinations(
    context: WhitelistedBudgetMatchPromptContext
  ): Promise<AiBudgetRecommendationOutput>;
  generateDestinationPlan(
    context: WhitelistedGeneratePlanPromptContext
  ): Promise<AiDestinationPlanOutput>;
  suggestPlanRefinement(
    context: WhitelistedCopilotPromptContext
  ): Promise<AiCopilotPatchOutput>;
}

const BUDGET_MATCH_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    recommendations: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          slug: { type: "STRING" },
          whyRecommended: { type: "STRING" },
          highlights: {
            type: "ARRAY",
            items: { type: "STRING" },
          },
        },
        required: ["slug", "whyRecommended", "highlights"],
      },
    },
  },
  required: ["recommendations"],
};

const DESTINATION_PLAN_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    recommendationReason: { type: "STRING" },
    days: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          dayNumber: { type: "INTEGER" },
          theme: { type: "STRING" },
          stops: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                timeSlot: {
                  type: "STRING",
                  enum: ["Morning", "Afternoon", "Evening"],
                },
                curatedSpotSlug: { type: "STRING", nullable: true },
                title: { type: "STRING" },
                notes: { type: "STRING" },
              },
              required: ["timeSlot", "title", "notes"],
            },
          },
        },
        required: ["dayNumber", "theme", "stops"],
      },
    },
  },
  required: ["recommendationReason", "days"],
};

const COPILOT_PATCH_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING" },
    changeNotes: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
    days: DESTINATION_PLAN_RESPONSE_SCHEMA.properties.days,
  },
  required: ["summary", "changeNotes", "days"],
};

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
  error?: {
    code?: number;
    status?: string;
    message?: string;
  };
}

function extractGeminiJsonText(payload: GeminiGenerateContentResponse): string {
  const parts = payload.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new AiProviderError(
      "INVALID_OUTPUT",
      "Gemini response contained no candidate parts."
    );
  }
  const text = parts
    .map((p) => (typeof p.text === "string" ? p.text : ""))
    .join("")
    .trim();
  if (!text) {
    throw new AiProviderError("INVALID_OUTPUT", "Gemini response text was empty.");
  }
  return text
    .replace(/^```json\s*/i, "")
    .replace(/```$/i, "")
    .trim();
}

export interface GeminiProviderOptions {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

/**
 * Gemini Developer API Free-Tier provider using native `fetch` against `v1beta`
 * `generateContent` with JSON schema enforcement (`responseMimeType` + `responseSchema`),
 * strict PII pre-flight checks, timeout control, and one Zod repair retry.
 */
export class GeminiPlannerProvider implements PlannerAiProvider {
  readonly name = "gemini" as const;
  readonly model: string;
  private readonly apiKey?: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(options: GeminiProviderOptions = {}) {
    this.apiKey = (options.apiKey ?? env.geminiApiKey)?.trim() || undefined;
    this.model = options.model ?? env.geminiModel;
    this.baseUrl = (options.baseUrl ?? env.geminiApiBaseUrl).replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? env.geminiTimeoutMs;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  private async callGenerateContentJson(params: {
    systemInstruction: string;
    promptJson: string;
    responseSchema: Record<string, unknown>;
  }): Promise<unknown> {
    if (!this.apiKey) {
      throw new AiProviderError(
        "PROVIDER_UNAVAILABLE",
        "GEMINI_API_KEY is not configured."
      );
    }

    if (containsPiiSignals(params.promptJson)) {
      throw new AiProviderError(
        "PII_GUARD_BLOCKED",
        "Prompt payload rejected by zero-PII defense-in-depth guard."
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const endpoint = `${this.baseUrl}/models/${encodeURIComponent(this.model)}:generateContent`;
      const response = await this.fetchFn(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": this.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: params.systemInstruction }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: params.promptJson }],
            },
          ],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 1400,
            responseMimeType: "application/json",
            responseSchema: params.responseSchema,
          },
        }),
        signal: controller.signal,
      });

      if (response.status === 429) {
        throw new AiProviderError(
          "PROVIDER_QUOTA_EXHAUSTED",
          "Gemini API free-tier quota or RPM limit reached."
        );
      }

      if (!response.ok) {
        throw new AiProviderError(
          "PROVIDER_UNAVAILABLE",
          `Gemini API returned HTTP ${response.status}.`
        );
      }

      const data = (await response.json()) as GeminiGenerateContentResponse;
      const rawText = extractGeminiJsonText(data);
      try {
        return JSON.parse(rawText);
      } catch {
        throw new AiProviderError(
          "INVALID_OUTPUT",
          "Gemini returned malformed JSON text."
        );
      }
    } catch (error) {
      if (error instanceof AiProviderError) {
        throw error;
      }
      if (error instanceof Error && error.name === "AbortError") {
        throw new AiProviderError(
          "PROVIDER_TIMEOUT",
          `Gemini request timed out after ${this.timeoutMs}ms.`
        );
      }
      throw new AiProviderError(
        "PROVIDER_UNAVAILABLE",
        error instanceof Error ? error.message : "Gemini request failed."
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private async runWithSingleRepairRetry<T>(params: {
    systemInstruction: string;
    promptJson: string;
    responseSchema: Record<string, unknown>;
    validate: (raw: unknown) => T;
  }): Promise<T> {
    let lastError: AiProviderError | null = null;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const suffix =
        attempt === 0
          ? ""
          : `\nREPAIR INSTRUCTION: Previous JSON failed schema checks (${lastError?.message ?? "invalid format"}). Output valid strict JSON matching all required fields and candidate slugs only.`;

      try {
        const parsed = await this.callGenerateContentJson({
          systemInstruction: params.systemInstruction,
          promptJson: `${params.promptJson}${suffix}`,
          responseSchema: params.responseSchema,
        });
        return params.validate(parsed);
      } catch (error) {
        if (error instanceof AiProviderError) {
          if (error.code !== "INVALID_OUTPUT" || attempt === 1) {
            throw error;
          }
          lastError = error;
          continue;
        }
        throw error;
      }
    }

    throw lastError ?? new AiProviderError("INVALID_OUTPUT", "AI validation failed.");
  }

  async recommendBudgetDestinations(
    context: WhitelistedBudgetMatchPromptContext
  ): Promise<AiBudgetRecommendationOutput> {
    const allowedSlugs = new Set(context.candidates.map((c) => c.slug));
    const systemInstruction = [
      "You are Routefolio, a factual Indian travel planner assistant.",
      "Pick destinations strictly from the provided candidate slugs. Never invent slugs, cities, prices, or live availability.",
      "Explain clearly why each destination matches stay + intercity travel budget, season, duration, or interests in concise natural prose.",
    ].join(" ");

    const promptJson = JSON.stringify(context);

    return this.runWithSingleRepairRetry({
      systemInstruction,
      promptJson,
      responseSchema: BUDGET_MATCH_RESPONSE_SCHEMA,
      validate: (raw) => {
        const parsed = aiBudgetRecommendationOutputSchema.safeParse(raw);
        if (!parsed.success) {
          throw new AiProviderError(
            "INVALID_OUTPUT",
            parsed.error.issues[0]?.message ?? "Budget recommendation schema invalid."
          );
        }
        const grounded = parsed.data.recommendations.filter((r) =>
          allowedSlugs.has(r.slug)
        );
        if (grounded.length === 0) {
          throw new AiProviderError(
            "INVALID_OUTPUT",
            "Model returned zero valid catalog slugs."
          );
        }
        return { recommendations: grounded };
      },
    });
  }

  async generateDestinationPlan(
    context: WhitelistedGeneratePlanPromptContext
  ): Promise<AiDestinationPlanOutput> {
    const allowedSpots = new Set(context.curatedSpots.map((s) => s.slug));
    const systemInstruction = [
      "You are Routefolio, a factual Indian trip planner.",
      `Build an itinerary covering Day 1 through Day ${context.constraints.daysCount} for ${context.constraints.destinationName}.`,
      "Anchor sightseeing stops to the provided curatedSpots using exact curatedSpotSlug values whenever referencing a spot; use curatedSpotSlug null only for arrival/transit/departure buffer stops.",
      "Never fabricate prices or hotel booking confirmations.",
    ].join(" ");

    const promptJson = JSON.stringify(context);

    return this.runWithSingleRepairRetry({
      systemInstruction,
      promptJson,
      responseSchema: DESTINATION_PLAN_RESPONSE_SCHEMA,
      validate: (raw) => {
        const parsed = aiDestinationPlanOutputSchema.safeParse(raw);
        if (!parsed.success) {
          throw new AiProviderError(
            "INVALID_OUTPUT",
            parsed.error.issues[0]?.message ?? "Trip plan schema invalid."
          );
        }
        const sanitizedDays = parsed.data.days.map((day) => ({
          ...day,
          stops: day.stops.map((stop) => ({
            ...stop,
            curatedSpotSlug:
              stop.curatedSpotSlug && allowedSpots.has(stop.curatedSpotSlug)
                ? stop.curatedSpotSlug
                : null,
          })),
        }));
        return {
          recommendationReason: scrubPiiText(parsed.data.recommendationReason),
          days: sanitizedDays,
        };
      },
    });
  }

  async suggestPlanRefinement(
    context: WhitelistedCopilotPromptContext
  ): Promise<AiCopilotPatchOutput> {
    const allowedSpots = new Set(context.curatedSpots.map((s) => s.slug));
    const systemInstruction = [
      "You are Routefolio Copilot, an approval-gated Indian trip itinerary assistant.",
      `Refine the existing ${context.constraints.daysCount}-day ${context.constraints.destinationName} plan strictly per the user's travel request.`,
      "Keep all sightseeing attractions grounded to curatedSpots using exact curatedSpotSlug values; set curatedSpotSlug to null only for transit/arrival buffer stops.",
      "Do not invent prices, hotel bookings, or unverified spots.",
    ].join(" ");

    const promptJson = JSON.stringify(context);

    return this.runWithSingleRepairRetry({
      systemInstruction,
      promptJson,
      responseSchema: COPILOT_PATCH_RESPONSE_SCHEMA,
      validate: (raw) => {
        const parsed = aiCopilotPatchOutputSchema.safeParse(raw);
        if (!parsed.success) {
          throw new AiProviderError(
            "INVALID_OUTPUT",
            parsed.error.issues[0]?.message ?? "Copilot patch schema invalid."
          );
        }
        return {
          summary: scrubPiiText(parsed.data.summary),
          changeNotes: parsed.data.changeNotes.map((note) => scrubPiiText(note)),
          days: parsed.data.days.map((day) => ({
            ...day,
            stops: day.stops.map((stop) => ({
              ...stop,
              curatedSpotSlug:
                stop.curatedSpotSlug && allowedSpots.has(stop.curatedSpotSlug)
                  ? stop.curatedSpotSlug
                  : null,
            })),
          })),
        };
      },
    });
  }
}

/**
 * Rule-based deterministic planner operating offline at ₹0 with zero external
 * dependencies. Ranks destinations using exact PostgreSQL budget/season/interest fit
 * and schedules curated PostgreSQL attraction stops across trip days.
 */
export class DeterministicPlannerProvider implements PlannerAiProvider {
  readonly name = "deterministic" as const;
  readonly model = "deterministic-indian-planner-v1";

  isConfigured(): boolean {
    return true;
  }

  async recommendBudgetDestinations(
    context: WhitelistedBudgetMatchPromptContext
  ): Promise<AiBudgetRecommendationOutput> {
    const { constraints, candidates } = context;

    const scored = [...candidates]
      .map((candidate) => {
        const seasonMatch = constraints.month
          ? candidate.bestMonths.includes(constraints.month)
          : false;
        const durationFit =
          constraints.nights >= candidate.idealNightsMin &&
          constraints.nights <= candidate.idealNightsMax;
        const interestMatchCount = constraints.interestTags.filter((tag) => {
          const catMatch = candidate.category.toLowerCase().includes(tag);
          const actMatch = candidate.activities.some((a) =>
            a.toLowerCase().includes(tag)
          );
          return catMatch || actMatch;
        }).length;

        const budgetSlack = constraints.budgetRupees - candidate.estStayTravelRupees;
        const score =
          (candidate.withinBudget ? 50 : -Math.min(40, Math.abs(budgetSlack) / 1000)) +
          (seasonMatch ? 20 : 0) +
          (durationFit ? 15 : 0) +
          interestMatchCount * 10;

        return { candidate, seasonMatch, durationFit, interestMatchCount, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    const recommendations = scored.map(
      ({ candidate, seasonMatch, durationFit, interestMatchCount }) => {
        const reasons: string[] = [];
        if (candidate.withinBudget) {
          reasons.push(
            `Estimated stay and intercity travel (~₹${candidate.estStayTravelRupees.toLocaleString("en-IN")}) fits comfortably within your ₹${constraints.budgetRupees.toLocaleString("en-IN")} stay-and-travel budget`
          );
        } else {
          reasons.push(
            `Closest sandbox stay-and-travel option (~₹${candidate.estStayTravelRupees.toLocaleString("en-IN")}) near your ₹${constraints.budgetRupees.toLocaleString("en-IN")} budget`
          );
        }

        if (seasonMatch && constraints.month) {
          reasons.push(`${constraints.month} sits inside its peak season`);
        }
        if (durationFit) {
          reasons.push(
            `well suited for a ${constraints.nights}-night stay (${candidate.idealNightsMin}–${candidate.idealNightsMax} nights recommended)`
          );
        }
        if (interestMatchCount > 0) {
          reasons.push(`aligned with your selected travel interests`);
        }

        const highlights =
          candidate.activities.length > 0
            ? candidate.activities.slice(0, 3)
            : [
                `${candidate.category.toLowerCase()} sights`,
                `${candidate.state} culture`,
              ];

        return {
          slug: candidate.slug,
          whyRecommended: `${reasons.join("; ")}.`,
          highlights,
        };
      }
    );

    if (recommendations.length === 0) {
      logger.warn("Deterministic budget recommender received empty candidates list");
      throw new AiProviderError(
        "INVALID_OUTPUT",
        "No active destinations matched candidate criteria."
      );
    }

    return { recommendations };
  }

  async generateDestinationPlan(
    context: WhitelistedGeneratePlanPromptContext
  ): Promise<AiDestinationPlanOutput> {
    const { constraints, curatedSpots } = context;
    const totalDays = constraints.daysCount;
    const spotsPerDayTarget =
      constraints.pace === "RELAXED" ? 2 : constraints.pace === "FAST" ? 3 : 2;

    const days: AiDestinationPlanOutput["days"] = [];
    let spotCursor = 0;

    for (let dayNumber = 1; dayNumber <= totalDays; dayNumber += 1) {
      const stops: AiDestinationPlanOutput["days"][number]["stops"] = [];
      let theme = `${constraints.destinationName} Exploration`;

      if (dayNumber === 1) {
        theme = `Arrival from ${constraints.originCity} & Local Orientation`;
        stops.push({
          timeSlot: "Morning",
          curatedSpotSlug: null,
          title: `Arrive in ${constraints.destinationName} & check into stay`,
          notes: `Settle in after intercity travel from ${constraints.originCity} and review local sunset timings.`,
        });
        if (curatedSpots[spotCursor]) {
          const spot = curatedSpots[spotCursor]!;
          spotCursor += 1;
          stops.push({
            timeSlot: "Afternoon",
            curatedSpotSlug: spot.slug,
            title: spot.name,
            notes: spot.description,
          });
        }
        if (curatedSpots[spotCursor] && spotsPerDayTarget >= 2) {
          const spot = curatedSpots[spotCursor]!;
          spotCursor += 1;
          stops.push({
            timeSlot: "Evening",
            curatedSpotSlug: spot.slug,
            title: spot.name,
            notes: spot.description,
          });
        }
      } else if (dayNumber === totalDays) {
        theme = `Morning Sights & Return to ${constraints.originCity}`;
        if (curatedSpots.length > 0) {
          const spot = curatedSpots[spotCursor % curatedSpots.length]!;
          spotCursor += 1;
          stops.push({
            timeSlot: "Morning",
            curatedSpotSlug: spot.slug,
            title: spot.name,
            notes: spot.description,
          });
        }
        stops.push({
          timeSlot: "Afternoon",
          curatedSpotSlug: null,
          title: `Check out & begin return transit to ${constraints.originCity}`,
          notes: "Allow buffer time before intercity station or airport departure.",
        });
      } else {
        const slots: Array<"Morning" | "Afternoon" | "Evening"> =
          spotsPerDayTarget >= 3
            ? ["Morning", "Afternoon", "Evening"]
            : ["Morning", "Afternoon"];
        const primarySpot =
          curatedSpots.length > 0
            ? curatedSpots[spotCursor % curatedSpots.length]
            : undefined;
        if (primarySpot) {
          theme = `${primarySpot.category} & ${constraints.destinationName} Highlights`;
        }
        for (const timeSlot of slots) {
          if (curatedSpots.length === 0) break;
          const spot = curatedSpots[spotCursor % curatedSpots.length]!;
          spotCursor += 1;
          stops.push({
            timeSlot,
            curatedSpotSlug: spot.slug,
            title: spot.name,
            notes: spot.description,
          });
        }
      }

      if (stops.length === 0) {
        stops.push({
          timeSlot: "Morning",
          curatedSpotSlug: null,
          title: `Leisurely walk through ${constraints.destinationName}`,
          notes: `Flexible local sightseeing aligned with your ${constraints.pace.toLowerCase()} pace.`,
        });
      }

      days.push({
        dayNumber,
        theme,
        stops,
      });
    }

    const reasonParts = [
      `Built a ${constraints.nights}-night (${totalDays}-day) ${constraints.pace.toLowerCase()} plan for ${constraints.destinationName}`,
      `estimated at ₹${constraints.estStayTravelRupees.toLocaleString("en-IN")} for ${constraints.stayTier.toLowerCase()} stays and intercity transit from ${constraints.originCity}`,
    ];

    return {
      recommendationReason: `${reasonParts.join(", ")}.`,
      days,
    };
  }

  async suggestPlanRefinement(
    context: WhitelistedCopilotPromptContext
  ): Promise<AiCopilotPatchOutput> {
    const lower = context.instruction.toLowerCase();
    const spots = context.curatedSpots;
    const spotBySlug = new Map(spots.map((s) => [s.slug, s]));
    const dayMatch = lower.match(/\bday\s*(\d{1,2})\b/);
    const targetDayNumber = dayMatch ? Number(dayMatch[1]) : null;

    const wantsRelaxed =
      /\b(relax|slow|light|easy|calm|less|trim|reduce|unhurried)\b/.test(lower);
    const wantsMoreStops = /\b(more|add|pack|busy|active|full|extra)\b/.test(lower);

    const usedSlugs = new Set<string>();
    for (const day of context.currentDays) {
      for (const stop of day.stops) {
        if (stop.curatedSpotSlug) usedSlugs.add(stop.curatedSpotSlug);
      }
    }

    const unusedSpots = spots.filter((s) => !usedSlugs.has(s.slug));
    const keywordTerms = lower
      .split(/[^a-z]+/)
      .filter(
        (w) =>
          w.length >= 4 && !["make", "swap", "more", "less", "trip", "plan"].includes(w)
      );

    const preferredUnused = unusedSpots.filter((s) => {
      const hay = `${s.name} ${s.category} ${s.description}`.toLowerCase();
      return keywordTerms.some((term) => hay.includes(term));
    });
    const replacementPool =
      preferredUnused.length > 0
        ? preferredUnused
        : unusedSpots.length > 0
          ? unusedSpots
          : spots;

    let poolIdx = 0;
    const changeNotes: string[] = [];

    const proposedDays: AiCopilotPatchOutput["days"] = context.currentDays.map((day) => {
      const isTargetDay = targetDayNumber === null || day.dayNumber === targetDayNumber;
      const baseStops = day.stops.map((stop) => {
        const spot = stop.curatedSpotSlug
          ? spotBySlug.get(stop.curatedSpotSlug)
          : undefined;
        return {
          timeSlot: stop.timeSlot,
          curatedSpotSlug: stop.curatedSpotSlug ?? null,
          title: spot ? spot.name : stop.title,
          notes:
            spot?.description ??
            `Flexible ${stop.timeSlot.toLowerCase()} slot in ${context.constraints.destinationName}.`,
        };
      });

      if (!isTargetDay) {
        return {
          dayNumber: day.dayNumber,
          theme: day.theme,
          stops: baseStops,
        };
      }

      if (wantsRelaxed && baseStops.length > 2) {
        const trimmed = baseStops.slice(0, 2);
        changeNotes.push(
          `Day ${day.dayNumber}: trimmed schedule to ${trimmed.length} stops for an unhurried pace.`
        );
        return {
          dayNumber: day.dayNumber,
          theme: day.theme.includes("Relaxed") ? day.theme : `${day.theme} (Relaxed)`,
          stops: trimmed,
        };
      }

      if (wantsMoreStops && baseStops.length < 3 && replacementPool.length > 0) {
        const nextSpot = replacementPool[poolIdx % replacementPool.length]!;
        poolIdx += 1;
        const usedSlots = new Set(baseStops.map((s) => s.timeSlot));
        const openSlot: "Morning" | "Afternoon" | "Evening" = !usedSlots.has("Evening")
          ? "Evening"
          : !usedSlots.has("Afternoon")
            ? "Afternoon"
            : "Morning";
        changeNotes.push(
          `Day ${day.dayNumber}: added curated stop "${nextSpot.name}" in ${openSlot}.`
        );
        return {
          dayNumber: day.dayNumber,
          theme: day.theme,
          stops: [
            ...baseStops,
            {
              timeSlot: openSlot,
              curatedSpotSlug: nextSpot.slug,
              title: nextSpot.name,
              notes: nextSpot.description,
            },
          ],
        };
      }

      // Default: swap or refresh one sightseeing stop with another grounded PostgreSQL attraction
      if (replacementPool.length > 0) {
        const nextSpot = replacementPool[poolIdx % replacementPool.length]!;
        poolIdx += 1;
        const swapIndex = baseStops.findIndex((s) => s.curatedSpotSlug !== null);
        const idxToReplace = swapIndex >= 0 ? swapIndex : 0;
        const oldTitle = baseStops[idxToReplace]?.title ?? "current stop";
        const updatedStops = baseStops.map((stop, i) =>
          i === idxToReplace
            ? {
                timeSlot: stop.timeSlot,
                curatedSpotSlug: nextSpot.slug,
                title: nextSpot.name,
                notes: nextSpot.description,
              }
            : stop
        );
        if (oldTitle !== nextSpot.name) {
          changeNotes.push(
            `Day ${day.dayNumber}: suggested replacing "${oldTitle}" with curated attraction "${nextSpot.name}".`
          );
        } else {
          changeNotes.push(
            `Day ${day.dayNumber}: refreshed pacing notes around "${nextSpot.name}".`
          );
        }
        return {
          dayNumber: day.dayNumber,
          theme: day.theme,
          stops: updatedStops,
        };
      }

      return {
        dayNumber: day.dayNumber,
        theme: day.theme,
        stops: baseStops,
      };
    });

    if (changeNotes.length === 0) {
      changeNotes.push(
        `Adjusted pacing notes for ${context.constraints.destinationName} while keeping verified catalog stops.`
      );
    }

    return {
      summary: `Proposed ${targetDayNumber ? `Day ${targetDayNumber}` : "trip plan"} update grounded in ${context.constraints.destinationName}'s curated attractions.`,
      changeNotes: changeNotes.slice(0, 4),
      days: proposedDays,
    };
  }
}
