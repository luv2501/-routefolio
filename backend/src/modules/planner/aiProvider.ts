import { env } from "../../config/env.js";
import { logger } from "../../shared/logger.js";
import {
  type AttractionMatchCandidate,
  extractRequestedDayNumber,
  matchAttractionFromInstruction,
  normalizeAttractionText,
  splitQueryTokens,
} from "./attractionMatcher.js";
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

export type PlannerAiProviderName = "gemini" | "groq" | "openrouter" | "deterministic";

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
  readonly name: PlannerAiProviderName;
  readonly model: string;
  isConfigured(): boolean;
  getServedMeta?(): { provider: PlannerAiProviderName; model: string };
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
                isUnverified: { type: "BOOLEAN", nullable: true },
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

interface StructuredAiSpec<T> {
  systemInstruction: string;
  jsonShapeHint: string;
  promptJson: string;
  responseSchema: Record<string, unknown>;
  validate: (raw: unknown) => T;
}

function cleanJsonFence(raw: string): string {
  return raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
}

function buildBudgetMatchSpec(
  context: WhitelistedBudgetMatchPromptContext
): StructuredAiSpec<AiBudgetRecommendationOutput> {
  const allowedSlugs = new Set(context.candidates.map((c) => c.slug));
  return {
    systemInstruction: [
      "You are Routefolio, a factual Indian travel planner assistant.",
      "Pick destinations strictly from the provided candidate slugs. Never invent slugs, cities, prices, or live availability.",
      "Explain clearly why each destination matches stay + intercity travel budget, season, duration, or interests in concise natural prose.",
    ].join(" "),
    jsonShapeHint:
      'Output valid JSON: {"recommendations":[{"slug":"<candidate-slug>","whyRecommended":"<12-320 chars>","highlights":["<item1>","<item2>"]}]}',
    promptJson: JSON.stringify(context),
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
      return {
        recommendations: grounded.map((r) => ({
          ...r,
          whyRecommended: scrubPiiText(r.whyRecommended),
          highlights: r.highlights.map((h) => scrubPiiText(h)),
        })),
      };
    },
  };
}

function buildGeneratePlanSpec(
  context: WhitelistedGeneratePlanPromptContext
): StructuredAiSpec<AiDestinationPlanOutput> {
  const allowedSpots = new Set(context.curatedSpots.map((s) => s.slug));
  return {
    systemInstruction: [
      "You are Routefolio, a factual Indian trip planner.",
      `Build a day-by-day trip plan covering Day 1 through Day ${context.constraints.daysCount} for ${context.constraints.destinationName}.`,
      "Anchor sightseeing stops to the provided curatedSpots using exact curatedSpotSlug values whenever referencing a spot; set curatedSpotSlug to null only for arrival, transit, or departure buffer stops.",
      "Respect groundedInventory transfer guidance, routingContext (including ferry/island constraints), and weatherContext. Never fabricate prices, weather outside the 16-day forecast window, or live bookings.",
    ].join(" "),
    jsonShapeHint:
      'Output valid JSON: {"recommendationReason":"<12-320 chars>","days":[{"dayNumber":1,"theme":"<string>","stops":[{"timeSlot":"Morning|Afternoon|Evening","curatedSpotSlug":"<spot-slug-or-null>","title":"<string>","notes":"<8-260 chars>"}]}]}',
    promptJson: JSON.stringify(context),
    responseSchema: DESTINATION_PLAN_RESPONSE_SCHEMA,
    validate: (raw) => {
      const parsed = aiDestinationPlanOutputSchema.safeParse(raw);
      if (!parsed.success) {
        throw new AiProviderError(
          "INVALID_OUTPUT",
          parsed.error.issues[0]?.message ?? "Trip plan schema invalid."
        );
      }
      const seenGlobalSlugs = new Set<string>();
      const sanitizedDays = parsed.data.days.map((day) => ({
        ...day,
        theme: scrubPiiText(day.theme),
        stops: day.stops.map((stop) => {
          let curatedSlug: string | null = null;
          if (
            stop.curatedSpotSlug &&
            allowedSpots.has(stop.curatedSpotSlug) &&
            !seenGlobalSlugs.has(stop.curatedSpotSlug)
          ) {
            curatedSlug = stop.curatedSpotSlug;
            seenGlobalSlugs.add(stop.curatedSpotSlug);
          }
          return {
            ...stop,
            title: scrubPiiText(stop.title),
            notes: scrubPiiText(stop.notes),
            curatedSpotSlug: curatedSlug,
          };
        }),
      }));
      return {
        recommendationReason: scrubPiiText(parsed.data.recommendationReason),
        days: sanitizedDays,
      };
    },
  };
}

function buildCopilotPatchSpec(
  context: WhitelistedCopilotPromptContext
): StructuredAiSpec<AiCopilotPatchOutput> {
  const allowedSpots = new Set(context.curatedSpots.map((s) => s.slug));
  return {
    systemInstruction: [
      "You are Routefolio Copilot, an approval-gated Indian trip assistant.",
      `Refine the existing ${context.constraints.daysCount}-day ${context.constraints.destinationName} trip plan strictly per the user's request.`,
      "Match stops by exact attraction name or ID; never remove, replace, or alter unrelated stops merely because they share generic words like Monastery, Temple, Lake, Fort, or Falls.",
      "Refer to the schedule as 'trip plan' or 'day-by-day plan' rather than 'itinerary' in summary and changeNotes.",
      "If the request is ambiguous across two or more matching stops (e.g., naming only a generic type when multiple exist), leave all days completely unchanged and ask for clarification listing the matching options.",
      "Handle add, remove, replace, rearrange, stop-count, and pace adjustments cleanly while preserving unrelated days and stops. Never duplicate attractions across days. For destination-specific places outside curatedSpots, set curatedSpotSlug to null and isUnverified to true without inventing coordinates, ticket prices, or opening hours.",
    ].join(" "),
    jsonShapeHint:
      'Output valid JSON: {"summary":"<string>","changeNotes":["<string>"],"days":[{"dayNumber":1,"theme":"<string>","stops":[{"timeSlot":"Morning|Afternoon|Evening","curatedSpotSlug":"<spot-slug-or-null>","title":"<string>","notes":"<8-260 chars>","isUnverified":false}]}]}',
    promptJson: JSON.stringify(context),
    responseSchema: COPILOT_PATCH_RESPONSE_SCHEMA,
    validate: (raw) => {
      const parsed = aiCopilotPatchOutputSchema.safeParse(raw);
      if (!parsed.success) {
        throw new AiProviderError(
          "INVALID_OUTPUT",
          parsed.error.issues[0]?.message ?? "Copilot patch schema invalid."
        );
      }
      const seenGlobalSlugs = new Set<string>();
      const seenTitles = new Set<string>();
      return {
        summary: scrubPiiText(parsed.data.summary),
        changeNotes: parsed.data.changeNotes.map((note) => scrubPiiText(note)),
        days: parsed.data.days.map((day) => ({
          ...day,
          theme: scrubPiiText(day.theme),
          stops: day.stops.map((stop) => {
            const cleanTitle = scrubPiiText(stop.title);
            const titleKey = cleanTitle.toLowerCase();
            let curatedSlug: string | null = null;
            if (
              stop.curatedSpotSlug &&
              allowedSpots.has(stop.curatedSpotSlug) &&
              !seenGlobalSlugs.has(stop.curatedSpotSlug) &&
              !seenTitles.has(titleKey)
            ) {
              curatedSlug = stop.curatedSpotSlug;
              seenGlobalSlugs.add(stop.curatedSpotSlug);
              seenTitles.add(titleKey);
            }
            const isTransitBuffer =
              /^(arrive|check\s*out|open\s+|return|departure|flexible\s+leisure)/i.test(
                cleanTitle
              );
            return {
              ...stop,
              title: cleanTitle,
              notes: scrubPiiText(stop.notes),
              curatedSpotSlug: curatedSlug,
              isUnverified: curatedSlug
                ? false
                : Boolean(stop.isUnverified ?? !isTransitBuffer),
            };
          }),
        })),
      };
    },
  };
}

async function runWithSingleRepairRetry<T>(
  spec: StructuredAiSpec<T>,
  invokeRawJson: (systemInstruction: string, promptJson: string) => Promise<unknown>
): Promise<T> {
  let lastError: AiProviderError | null = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const suffix =
      attempt === 0
        ? ""
        : `\nREPAIR INSTRUCTION: Previous JSON failed schema checks (${lastError?.message ?? "invalid format"}). Output valid strict JSON matching all required fields and candidate slugs only.`;

    try {
      const parsed = await invokeRawJson(
        spec.systemInstruction,
        `${spec.promptJson}${suffix}`
      );
      return spec.validate(parsed);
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

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
}

function extractGeminiJsonText(payload: GeminiGenerateContentResponse): string {
  const parts = payload.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new AiProviderError(
      "INVALID_OUTPUT",
      "Gemini response contained no candidate parts."
    );
  }
  const text = cleanJsonFence(
    parts.map((p) => (typeof p.text === "string" ? p.text : "")).join("")
  );
  if (!text) {
    throw new AiProviderError("INVALID_OUTPUT", "Gemini response text was empty.");
  }
  return text;
}

export interface GeminiProviderOptions {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

/**
 * Gemini Developer API Free-Tier provider (`generateContent` + schema constraint).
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
      if (error instanceof AiProviderError) throw error;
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

  async recommendBudgetDestinations(
    context: WhitelistedBudgetMatchPromptContext
  ): Promise<AiBudgetRecommendationOutput> {
    const spec = buildBudgetMatchSpec(context);
    return runWithSingleRepairRetry(spec, (sys, prompt) =>
      this.callGenerateContentJson({
        systemInstruction: sys,
        promptJson: prompt,
        responseSchema: spec.responseSchema,
      })
    );
  }

  async generateDestinationPlan(
    context: WhitelistedGeneratePlanPromptContext
  ): Promise<AiDestinationPlanOutput> {
    const spec = buildGeneratePlanSpec(context);
    return runWithSingleRepairRetry(spec, (sys, prompt) =>
      this.callGenerateContentJson({
        systemInstruction: sys,
        promptJson: prompt,
        responseSchema: spec.responseSchema,
      })
    );
  }

  async suggestPlanRefinement(
    context: WhitelistedCopilotPromptContext
  ): Promise<AiCopilotPatchOutput> {
    const spec = buildCopilotPatchSpec(context);
    return runWithSingleRepairRetry(spec, (sys, prompt) =>
      this.callGenerateContentJson({
        systemInstruction: sys,
        promptJson: prompt,
        responseSchema: spec.responseSchema,
      })
    );
  }
}

export interface OpenAiCompatibleProviderOptions {
  name: "groq" | "openrouter";
  apiKey?: string;
  model: string;
  baseUrl: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  extraHeaders?: Record<string, string>;
}

interface OpenAiChatResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

/**
 * OpenAI-compatible JSON-mode provider used for genuinely free cloud inference endpoints
 * including Groq Free Tier (`openai/gpt-oss-20b`) and OpenRouter Free (`openrouter/free`).
 */
export class OpenAiCompatiblePlannerProvider implements PlannerAiProvider {
  readonly name: "groq" | "openrouter";
  readonly model: string;
  private readonly apiKey?: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly extraHeaders: Record<string, string>;

  constructor(options: OpenAiCompatibleProviderOptions) {
    this.name = options.name;
    this.apiKey = options.apiKey?.trim() || undefined;
    this.model = options.model;
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? env.geminiTimeoutMs;
    this.fetchFn = options.fetchFn ?? fetch;
    this.extraHeaders = options.extraHeaders ?? {};
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  private async callChatCompletionsJson(params: {
    systemInstruction: string;
    jsonShapeHint: string;
    promptJson: string;
  }): Promise<unknown> {
    if (!this.apiKey) {
      throw new AiProviderError(
        "PROVIDER_UNAVAILABLE",
        `${this.name.toUpperCase()} API key is not configured.`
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
      const response = await this.fetchFn(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
          ...this.extraHeaders,
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.3,
          max_tokens: 1400,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: `${params.systemInstruction} ${params.jsonShapeHint}`,
            },
            {
              role: "user",
              content: params.promptJson,
            },
          ],
        }),
        signal: controller.signal,
      });

      if (response.status === 429) {
        throw new AiProviderError(
          "PROVIDER_QUOTA_EXHAUSTED",
          `${this.name} free-tier rate or daily limit reached.`
        );
      }
      if (!response.ok) {
        throw new AiProviderError(
          "PROVIDER_UNAVAILABLE",
          `${this.name} API returned HTTP ${response.status}.`
        );
      }

      const data = (await response.json()) as OpenAiChatResponse;
      const content = cleanJsonFence(data.choices?.[0]?.message?.content ?? "");
      if (!content) {
        throw new AiProviderError(
          "INVALID_OUTPUT",
          `${this.name} returned empty JSON content.`
        );
      }
      try {
        return JSON.parse(content);
      } catch {
        throw new AiProviderError(
          "INVALID_OUTPUT",
          `${this.name} returned malformed JSON text.`
        );
      }
    } catch (error) {
      if (error instanceof AiProviderError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new AiProviderError(
          "PROVIDER_TIMEOUT",
          `${this.name} request timed out after ${this.timeoutMs}ms.`
        );
      }
      throw new AiProviderError(
        "PROVIDER_UNAVAILABLE",
        error instanceof Error ? error.message : `${this.name} request failed.`
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async recommendBudgetDestinations(
    context: WhitelistedBudgetMatchPromptContext
  ): Promise<AiBudgetRecommendationOutput> {
    const spec = buildBudgetMatchSpec(context);
    return runWithSingleRepairRetry(spec, (sys, prompt) =>
      this.callChatCompletionsJson({
        systemInstruction: sys,
        jsonShapeHint: spec.jsonShapeHint,
        promptJson: prompt,
      })
    );
  }

  async generateDestinationPlan(
    context: WhitelistedGeneratePlanPromptContext
  ): Promise<AiDestinationPlanOutput> {
    const spec = buildGeneratePlanSpec(context);
    return runWithSingleRepairRetry(spec, (sys, prompt) =>
      this.callChatCompletionsJson({
        systemInstruction: sys,
        jsonShapeHint: spec.jsonShapeHint,
        promptJson: prompt,
      })
    );
  }

  async suggestPlanRefinement(
    context: WhitelistedCopilotPromptContext
  ): Promise<AiCopilotPatchOutput> {
    const spec = buildCopilotPatchSpec(context);
    return runWithSingleRepairRetry(spec, (sys, prompt) =>
      this.callChatCompletionsJson({
        systemInstruction: sys,
        jsonShapeHint: spec.jsonShapeHint,
        promptJson: prompt,
      })
    );
  }
}

/**
 * Coordinates an ordered chain of configured live AI providers (e.g., Gemini -> Groq -> OpenRouter),
 * transparently recording which provider served each successful response before deterministic fallback.
 */
export class ChainedAiPlannerProvider implements PlannerAiProvider {
  private readonly providers: PlannerAiProvider[];
  private lastServed: { provider: PlannerAiProviderName; model: string } | null = null;

  constructor(providers: PlannerAiProvider[]) {
    this.providers = providers;
  }

  get configuredProviders(): PlannerAiProvider[] {
    return this.providers.filter((p) => p.isConfigured());
  }

  get name(): PlannerAiProviderName {
    return this.configuredProviders[0]?.name ?? this.providers[0]?.name ?? "gemini";
  }

  get model(): string {
    return (
      this.configuredProviders[0]?.model ?? this.providers[0]?.model ?? env.geminiModel
    );
  }

  isConfigured(): boolean {
    return this.configuredProviders.length > 0;
  }

  getServedMeta(): { provider: PlannerAiProviderName; model: string } {
    return this.lastServed ?? { provider: this.name, model: this.model };
  }

  private async executeAcrossChain<T>(
    run: (provider: PlannerAiProvider) => Promise<T>
  ): Promise<T> {
    const active = this.configuredProviders;
    if (active.length === 0) {
      throw new AiProviderError(
        "PROVIDER_UNAVAILABLE",
        "No live AI provider key is configured."
      );
    }

    let lastError: AiProviderError | null = null;
    for (const candidate of active) {
      try {
        const result = await run(candidate);
        this.lastServed = { provider: candidate.name, model: candidate.model };
        return result;
      } catch (err) {
        const typed =
          err instanceof AiProviderError
            ? err
            : new AiProviderError(
                "PROVIDER_UNAVAILABLE",
                err instanceof Error ? err.message : String(err)
              );
        if (typed.code === "PII_GUARD_BLOCKED") {
          throw typed;
        }
        lastError = typed;
        logger.warn("Live AI provider candidate failed, checking next in chain", {
          failedProvider: candidate.name,
          reason: typed.code,
        });
      }
    }

    throw (
      lastError ??
      new AiProviderError("PROVIDER_UNAVAILABLE", "All live providers failed.")
    );
  }

  recommendBudgetDestinations(
    context: WhitelistedBudgetMatchPromptContext
  ): Promise<AiBudgetRecommendationOutput> {
    return this.executeAcrossChain((p) => p.recommendBudgetDestinations(context));
  }

  generateDestinationPlan(
    context: WhitelistedGeneratePlanPromptContext
  ): Promise<AiDestinationPlanOutput> {
    return this.executeAcrossChain((p) => p.generateDestinationPlan(context));
  }

  suggestPlanRefinement(
    context: WhitelistedCopilotPromptContext
  ): Promise<AiCopilotPatchOutput> {
    return this.executeAcrossChain((p) => p.suggestPlanRefinement(context));
  }
}

export function createGroqPlannerProvider(
  overrides?: Partial<OpenAiCompatibleProviderOptions>
): OpenAiCompatiblePlannerProvider {
  return new OpenAiCompatiblePlannerProvider({
    name: "groq",
    apiKey: overrides?.apiKey ?? env.groqApiKey,
    model: overrides?.model ?? env.groqModel,
    baseUrl: overrides?.baseUrl ?? env.groqApiBaseUrl,
    timeoutMs: overrides?.timeoutMs ?? env.geminiTimeoutMs,
    fetchFn: overrides?.fetchFn,
  });
}

export function createOpenRouterPlannerProvider(
  overrides?: Partial<OpenAiCompatibleProviderOptions>
): OpenAiCompatiblePlannerProvider {
  return new OpenAiCompatiblePlannerProvider({
    name: "openrouter",
    apiKey: overrides?.apiKey ?? env.openrouterApiKey,
    model: overrides?.model ?? env.openrouterModel,
    baseUrl: overrides?.baseUrl ?? env.openrouterApiBaseUrl,
    timeoutMs: overrides?.timeoutMs ?? env.geminiTimeoutMs,
    fetchFn: overrides?.fetchFn,
    extraHeaders: {
      "HTTP-Referer": env.corsOrigins[0] ?? "https://routefolio.app",
      "X-Title": "Routefolio Travel Planner",
      ...(overrides?.extraHeaders ?? {}),
    },
  });
}

/**
 * Instantiates the ordered live AI provider chain honoring `AI_PRIMARY_PROVIDER`.
 */
export function createPrimaryAiProvider(): ChainedAiPlannerProvider {
  const byName: Record<"gemini" | "groq" | "openrouter", PlannerAiProvider> = {
    gemini: new GeminiPlannerProvider(),
    groq: createGroqPlannerProvider(),
    openrouter: createOpenRouterPlannerProvider(),
  };

  const defaultOrder: Array<"gemini" | "groq" | "openrouter"> = [
    "gemini",
    "groq",
    "openrouter",
  ];
  const preferred = env.aiPrimaryProvider;
  const order =
    preferred === "auto"
      ? defaultOrder
      : [preferred, ...defaultOrder.filter((name) => name !== preferred)];

  return new ChainedAiPlannerProvider(order.map((name) => byName[name]));
}

/**
 * Rule-based deterministic planner operating offline at ₹0 with zero external
 * dependencies. Supports budget-aware recommendations, destination day plans,
 * named attraction replacement, pacing edits, weather-aware and transfer-aware notes.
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
          reasons.push("aligned with your selected travel interests");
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
    const { constraints, curatedSpots, weatherContext, routingContext } = context;
    const totalDays = constraints.daysCount;
    const spotsPerDayTarget =
      constraints.pace === "RELAXED" ? 2 : constraints.pace === "FAST" ? 3 : 2;

    const days: AiDestinationPlanOutput["days"] = [];
    let spotCursor = 0;

    for (let dayNumber = 1; dayNumber <= totalDays; dayNumber += 1) {
      const stops: AiDestinationPlanOutput["days"][number]["stops"] = [];
      let theme: string;

      if (dayNumber === 1) {
        theme = `Arrival from ${constraints.originCity} & Local Orientation`;
        const arrivalNote = routingContext?.transferNote
          ? `Settle in after intercity travel from ${constraints.originCity}. ${routingContext.transferNote}`
          : `Settle in after intercity travel from ${constraints.originCity} and review local sunset timings.`;
        stops.push({
          timeSlot: "Morning",
          curatedSpotSlug: null,
          title: `Arrive in ${constraints.destinationName} & check into stay`,
          notes: arrivalNote.slice(0, 250),
        });
        if (spotCursor < curatedSpots.length) {
          const spot = curatedSpots[spotCursor]!;
          spotCursor += 1;
          stops.push({
            timeSlot: "Afternoon",
            curatedSpotSlug: spot.slug,
            title: spot.name,
            notes: spot.description,
          });
        }
        if (spotCursor < curatedSpots.length && spotsPerDayTarget >= 2) {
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
        theme = `Morning Breeze & Return to ${constraints.originCity}`;
        if (spotCursor < curatedSpots.length) {
          const spot = curatedSpots[spotCursor]!;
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
          notes:
            "Allow comfortable buffer time before intercity station, ferry, or airport departure.",
        });
      } else {
        const slots: Array<"Morning" | "Afternoon" | "Evening"> =
          spotsPerDayTarget >= 3
            ? ["Morning", "Afternoon", "Evening"]
            : ["Morning", "Afternoon"];
        const primarySpot =
          spotCursor < curatedSpots.length ? curatedSpots[spotCursor] : undefined;
        if (primarySpot) {
          theme = `${primarySpot.category} & ${constraints.destinationName} Highlights`;
        } else {
          theme = `Unhurried ${constraints.destinationName} Local Pace`;
        }
        for (const timeSlot of slots) {
          if (spotCursor >= curatedSpots.length) break;
          const spot = curatedSpots[spotCursor]!;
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
          title: `Slow local walk & markets in ${constraints.destinationName}`,
          notes: `Flexible leisure window since all ${curatedSpots.length} curated highlights are scheduled on earlier days.`,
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
      `estimated at ₹${constraints.estStayTravelRupees.toLocaleString("en-IN")} for ${constraints.stayTier.toLowerCase()} stays and transit from ${constraints.originCity}`,
    ];
    if (weatherContext?.withinForecastWindow && weatherContext.tempRangeC) {
      reasonParts.push(`live forecast around ${weatherContext.tempRangeC}`);
    }

    return {
      recommendationReason: `${reasonParts.join(", ")}.`.slice(0, 315),
      days,
    };
  }

  async suggestPlanRefinement(
    context: WhitelistedCopilotPromptContext
  ): Promise<AiCopilotPatchOutput> {
    const lower = context.instruction.toLowerCase();
    const spots = context.curatedSpots;
    const spotBySlug = new Map(spots.map((s) => [s.slug, s]));
    const requestedDay = extractRequestedDayNumber(
      context.instruction,
      context.currentDays.length
    );

    const cloneCurrentDays = (): AiCopilotPatchOutput["days"] =>
      context.currentDays.map((d) => ({
        dayNumber: d.dayNumber,
        theme: d.theme,
        stops: d.stops.map((s) => {
          const spot = s.curatedSpotSlug ? spotBySlug.get(s.curatedSpotSlug) : undefined;
          const isUnverified =
            !spot && !/^(?:arrive|check\s*out)\b/i.test(s.title.trim());
          return {
            timeSlot: s.timeSlot,
            curatedSpotSlug: s.curatedSpotSlug ?? null,
            title: spot ? spot.name : s.title,
            notes: spot?.description ?? `Scheduled ${s.timeSlot.toLowerCase()} stop.`,
            ...(isUnverified ? { isUnverified: true } : {}),
          };
        }),
      }));

    if (
      requestedDay !== null &&
      (requestedDay < 1 || requestedDay > context.currentDays.length)
    ) {
      return {
        summary: `Day ${requestedDay} is outside this ${context.currentDays.length}-day ${context.constraints.destinationName} trip, so your current plan was left unchanged.`,
        changeNotes: [
          `Valid days for this trip are Days 1–${context.currentDays.length}. Specify a day within range to adjust stops.`,
        ],
        days: cloneCurrentDays(),
      };
    }

    const daysWorking = cloneCurrentDays();
    const usedSlugs = new Set<string>();
    const usedTitles = new Set<string>();
    for (const day of daysWorking) {
      for (const stop of day.stops) {
        if (stop.curatedSpotSlug) usedSlugs.add(stop.curatedSpotSlug);
        usedTitles.add(normalizeAttractionText(stop.title));
      }
    }

    const targetDayIndices = new Set<number>(
      requestedDay !== null ? [requestedDay] : daysWorking.map((d) => d.dayNumber)
    );

    interface ScheduledRef {
      dayNumber: number;
      stopIndex: number;
      isTransitBuffer: boolean;
    }

    const isTransitOrBufferStop = (title: string, slug: string | null) =>
      slug === null &&
      /^(arrive|check\s*out|open\s+|flexible\s+|slow\s+local\s+walk)/i.test(title);

    const buildScheduledCandidates = (
      daySet: Set<number>,
      includeBuffers = true
    ): Array<AttractionMatchCandidate<ScheduledRef>> => {
      const list: Array<AttractionMatchCandidate<ScheduledRef>> = [];
      for (const day of daysWorking) {
        if (!daySet.has(day.dayNumber)) continue;
        day.stops.forEach((stop, stopIndex) => {
          const isBuffer = isTransitOrBufferStop(
            stop.title,
            stop.curatedSpotSlug ?? null
          );
          if (!includeBuffers && isBuffer) return;
          list.push({
            id: `${day.dayNumber}:${stopIndex}`,
            slug: stop.curatedSpotSlug ?? null,
            title: stop.title,
            dayNumber: day.dayNumber,
            meta: { dayNumber: day.dayNumber, stopIndex, isTransitBuffer: isBuffer },
          });
        });
      }
      return list;
    };

    const isRemoveIntent = /\b(remove|delete|drop|skip|omit|take\s+out|clear)\b/.test(
      lower
    );
    const isReplaceIntent =
      /\b(replace|swap|switch|substitute|instead\s+of|change)\b/.test(lower);
    const isRearrangeIntent =
      /\b(move|reorder|rearrange|reschedule|shift|reverse|earlier|later)\b/.test(lower);
    const isRecommendNew =
      /\b(recommend|discover|local|hidden|beyond|new|other|food|cafe|sunset|nature|culture)\b/.test(
        lower
      );

    const changeNotes: string[] = [];

    // 1. REMOVE INTENT (exact/distinctive match; asks clarification if ambiguous; never touches unrelated stops)
    if (isRemoveIntent) {
      const candidates = buildScheduledCandidates(targetDayIndices, false);
      const outcome = matchAttractionFromInstruction(context.instruction, candidates);

      if (outcome.status === "ambiguous") {
        return {
          summary: outcome.reason,
          changeNotes: [outcome.reason],
          days: cloneCurrentDays(),
        };
      }

      const slotFilter: "Morning" | "Afternoon" | "Evening" | null = /\bmorning\b/.test(
        lower
      )
        ? "Morning"
        : /\bafternoon\b/.test(lower)
          ? "Afternoon"
          : /\bevening\b/.test(lower)
            ? "Evening"
            : null;
      const { distinctive: qDist, generic: qGen } = splitQueryTokens(context.instruction);
      const hasNamedQuery = qDist.length > 0 || qGen.length > 0;

      if (outcome.status === "unique") {
        const targetDay = daysWorking.find(
          (d) => d.dayNumber === outcome.match.meta.dayNumber
        )!;
        const removedStop = targetDay.stops[outcome.match.meta.stopIndex]!;
        targetDay.stops = targetDay.stops.filter(
          (_, i) => i !== outcome.match.meta.stopIndex
        );
        if (targetDay.stops.length === 0) {
          targetDay.stops = [
            {
              timeSlot: removedStop.timeSlot,
              curatedSpotSlug: null,
              title: `Open pace & local relaxation in ${context.constraints.destinationName}`,
              notes: `Unscheduled window after removing ${removedStop.title}.`,
              isUnverified: false,
            },
          ];
        }
        changeNotes.push(`Day ${targetDay.dayNumber}: removed "${removedStop.title}".`);
        return {
          summary: changeNotes.join(" "),
          changeNotes,
          days: daysWorking,
        };
      }

      // Only allow slot-based or day-end removal if no distinct stop name was missed
      if (!hasNamedQuery && requestedDay !== null) {
        const targetDay = daysWorking.find((d) => d.dayNumber === requestedDay)!;
        const removeIdx = slotFilter
          ? targetDay.stops.findIndex((s) => s.timeSlot === slotFilter)
          : targetDay.stops.length - 1;
        if (removeIdx >= 0 && targetDay.stops.length > 1) {
          const [removed] = targetDay.stops.splice(removeIdx, 1);
          if (removed) {
            changeNotes.push(`Day ${targetDay.dayNumber}: removed "${removed.title}".`);
            return {
              summary: changeNotes.join(" "),
              changeNotes,
              days: daysWorking,
            };
          }
        }
      }

      return {
        summary: `No stop matching your request was found${requestedDay ? ` on Day ${requestedDay}` : ""} in this ${context.constraints.destinationName} plan, so no changes were made.`,
        changeNotes: [
          "Please name the exact stop from your trip schedule that you would like to remove.",
        ],
        days: cloneCurrentDays(),
      };
    }

    // Build unused candidate pool (catalog curatedSpots first, then unscheduled destination activities)
    interface UnusedRef {
      kind: "curated" | "activity";
      slug: string | null;
      title: string;
      notes: string;
      isUnverified: boolean;
    }

    const buildUnusedCandidates = (): Array<AttractionMatchCandidate<UnusedRef>> => {
      const list: Array<AttractionMatchCandidate<UnusedRef>> = [];
      for (const spot of spots) {
        if (
          usedSlugs.has(spot.slug) ||
          usedTitles.has(normalizeAttractionText(spot.name))
        ) {
          continue;
        }
        list.push({
          id: spot.slug,
          slug: spot.slug,
          title: spot.name,
          meta: {
            kind: "curated",
            slug: spot.slug,
            title: spot.name,
            notes: spot.description,
            isUnverified: false,
          },
        });
      }
      for (const act of context.destinationActivities ?? []) {
        if (usedTitles.has(normalizeAttractionText(act))) continue;
        list.push({
          id: `act:${normalizeAttractionText(act)}`,
          slug: null,
          title: act,
          meta: {
            kind: "activity",
            slug: null,
            title: act,
            notes: `Destination-specific recommendation in ${context.constraints.destinationName} (beyond curated catalog — verify local timings before visiting).`,
            isUnverified: true,
          },
        });
      }
      return list;
    };

    const pickBestUnused = (
      clause: string,
      allowCurated = true
    ):
      | { status: "unique"; item: UnusedRef }
      | { status: "ambiguous"; reason: string }
      | { status: "none" } => {
      const pool = buildUnusedCandidates().filter(
        (c) => allowCurated || c.meta.kind === "activity"
      );
      if (pool.length === 0) return { status: "none" };

      const { distinctive: cDist, generic: cGen } = splitQueryTokens(clause);
      if (
        cDist.length > 0 ||
        (cGen.length > 0 &&
          !/\banother\b|\bother\b|\bdifferent\b|\bany\b/.test(clause.toLowerCase()))
      ) {
        const matched = matchAttractionFromInstruction(clause, pool);
        if (matched.status === "ambiguous") {
          return { status: "ambiguous", reason: matched.reason };
        }
        if (matched.status === "unique") {
          usedTitles.add(normalizeAttractionText(matched.match.meta.title));
          if (matched.match.meta.slug) usedSlugs.add(matched.match.meta.slug);
          return { status: "unique", item: matched.match.meta };
        }
      }

      // Thematic keyword score fallback when user gave general theme ("tea", "nature", "relax") or requested "another"
      const terms = [...cDist, ...cGen];
      let best = pool[0]!;
      let bestScore = -1;
      for (const candidate of pool) {
        const hay = `${candidate.title} ${candidate.meta.notes}`.toLowerCase();
        const themeScore =
          terms.filter((t) => hay.includes(t)).length * 10 +
          (candidate.meta.kind === "curated" ? 2 : 0);
        if (themeScore > bestScore) {
          bestScore = themeScore;
          best = candidate;
        }
      }
      usedTitles.add(normalizeAttractionText(best.meta.title));
      if (best.meta.slug) usedSlugs.add(best.meta.slug);
      return { status: "unique", item: best.meta };
    };

    // 2. REARRANGE INTENT (move stop to slot or day, never alters unrelated stops)
    if (isRearrangeIntent) {
      const targetSlot: "Morning" | "Afternoon" | "Evening" | null = /\bmorning\b/.test(
        lower
      )
        ? "Morning"
        : /\bafternoon\b/.test(lower)
          ? "Afternoon"
          : /\bevening\b/.test(lower)
            ? "Evening"
            : null;
      const toDayMatch = lower.match(/\bto\s+day\s*(\d{1,2})\b/);
      const moveTargetDayNum = toDayMatch ? Number(toDayMatch[1]) : null;

      if (
        moveTargetDayNum !== null &&
        (moveTargetDayNum < 1 || moveTargetDayNum > daysWorking.length)
      ) {
        return {
          summary: `Day ${moveTargetDayNum} is outside this ${daysWorking.length}-day trip, so your schedule was unchanged.`,
          changeNotes: [
            `Choose a valid destination day between Day 1 and Day ${daysWorking.length}.`,
          ],
          days: cloneCurrentDays(),
        };
      }

      const fromDayMatch = lower.match(/\bfrom\s+day\s*(\d{1,2})\b/);
      const sourceDayIndices = fromDayMatch
        ? new Set(
            [Number(fromDayMatch[1]) - 1].filter((i) => i >= 0 && i < daysWorking.length)
          )
        : moveTargetDayNum !== null
          ? new Set(daysWorking.map((_, idx) => idx))
          : targetDayIndices;
      const candidates = buildScheduledCandidates(sourceDayIndices, false);
      const outcome = matchAttractionFromInstruction(context.instruction, candidates);
      if (outcome.status === "ambiguous") {
        return {
          summary: outcome.reason,
          changeNotes: [outcome.reason],
          days: cloneCurrentDays(),
        };
      }

      if (outcome.status === "unique") {
        const srcDay = daysWorking.find(
          (d) => d.dayNumber === outcome.match.meta.dayNumber
        )!;
        const targetStop = srcDay.stops[outcome.match.meta.stopIndex]!;

        if (moveTargetDayNum !== null && moveTargetDayNum !== srcDay.dayNumber) {
          srcDay.stops.splice(outcome.match.meta.stopIndex, 1);
          if (srcDay.stops.length === 0) {
            srcDay.stops.push({
              timeSlot: targetStop.timeSlot,
              curatedSpotSlug: null,
              title: `Flexible break in ${context.constraints.destinationName}`,
              notes: `Open window after moving ${targetStop.title} to Day ${moveTargetDayNum}.`,
              isUnverified: false,
            });
          }
          const destDay = daysWorking.find((d) => d.dayNumber === moveTargetDayNum)!;
          destDay.stops.push({
            ...targetStop,
            timeSlot: targetSlot ?? targetStop.timeSlot,
          });
          changeNotes.push(
            `Moved "${targetStop.title}" from Day ${srcDay.dayNumber} to Day ${moveTargetDayNum}.`
          );
        } else if (targetSlot && targetStop.timeSlot !== targetSlot) {
          srcDay.stops[outcome.match.meta.stopIndex] = {
            ...targetStop,
            timeSlot: targetSlot,
          };
          const slotRank = { Morning: 0, Afternoon: 1, Evening: 2 };
          srcDay.stops.sort((a, b) => slotRank[a.timeSlot] - slotRank[b.timeSlot]);
          changeNotes.push(
            `Day ${srcDay.dayNumber}: moved "${targetStop.title}" to ${targetSlot} and reordered stops.`
          );
        }
      } else if (requestedDay !== null) {
        const day = daysWorking.find((d) => d.dayNumber === requestedDay)!;
        if (day.stops.length >= 2) {
          const first = day.stops[0]!;
          const last = day.stops[day.stops.length - 1]!;
          day.stops[0] = { ...last, timeSlot: first.timeSlot };
          day.stops[day.stops.length - 1] = { ...first, timeSlot: last.timeSlot };
          changeNotes.push(
            `Day ${day.dayNumber}: reordered stops by swapping "${first.title}" and "${last.title}".`
          );
        }
      }

      if (changeNotes.length === 0) {
        return {
          summary: `No matching stop change could be applied safely, so your schedule was unchanged.`,
          changeNotes: [
            "Name a stop in your trip plan and the target Day or Morning/Afternoon/Evening slot to move it.",
          ],
          days: cloneCurrentDays(),
        };
      }

      return {
        summary: changeNotes.join(" "),
        changeNotes: changeNotes.slice(0, 4),
        days: daysWorking,
      };
    }

    // 3. REPLACE INTENT (exact/distinctive match on old stop; non-duplicate/unambiguous replacement)
    if (isReplaceIntent) {
      const splitParts = context.instruction.split(/\b(?:with|for|to|by)\b/i);
      const oldClause = splitParts[0] ?? context.instruction;
      const newClause = splitParts.slice(1).join(" ") || "";

      const candidates = buildScheduledCandidates(targetDayIndices, false);
      const oldOutcome = matchAttractionFromInstruction(oldClause, candidates);

      if (oldOutcome.status === "ambiguous") {
        return {
          summary: oldOutcome.reason,
          changeNotes: [oldOutcome.reason],
          days: cloneCurrentDays(),
        };
      }

      let targetDay: (typeof daysWorking)[number] | undefined;
      let targetStopIdx = -1;

      if (oldOutcome.status === "unique") {
        targetDay = daysWorking.find(
          (d) => d.dayNumber === oldOutcome.match.meta.dayNumber
        );
        targetStopIdx = oldOutcome.match.meta.stopIndex;
      } else if (requestedDay !== null) {
        const { distinctive: oDist, generic: oGen } = splitQueryTokens(oldClause);
        if (oDist.length === 0 && oGen.length === 0) {
          targetDay = daysWorking.find((d) => d.dayNumber === requestedDay);
          targetStopIdx = targetDay
            ? targetDay.stops.findIndex((s) => s.curatedSpotSlug !== null)
            : -1;
        }
      }

      if (!targetDay || targetStopIdx < 0) {
        return {
          summary: `Could not find a matching stop${requestedDay ? ` on Day ${requestedDay}` : ""} to replace, so your schedule was unchanged.`,
          changeNotes: [
            "Please specify the exact attraction name from your current schedule to replace it.",
          ],
          days: cloneCurrentDays(),
        };
      }

      // Check if user named an attraction already scheduled elsewhere
      if (newClause.trim().length > 0) {
        const dupCheck = matchAttractionFromInstruction(
          newClause,
          buildScheduledCandidates(new Set(daysWorking.map((d) => d.dayNumber)), false)
        );
        if (dupCheck.status === "unique") {
          return {
            summary: `"${dupCheck.match.title}" is already scheduled on Day ${dupCheck.match.meta.dayNumber}, so no duplicate stop was added.`,
            changeNotes: [
              "Choose an unscheduled attraction or ask to move the existing stop between days instead.",
            ],
            days: cloneCurrentDays(),
          };
        }
      }

      const nextPick = pickBestUnused(newClause || lower);
      if (nextPick.status === "ambiguous") {
        return {
          summary: nextPick.reason,
          changeNotes: [nextPick.reason],
          days: cloneCurrentDays(),
        };
      }
      if (nextPick.status === "none") {
        return {
          summary: `All ${spots.length} curated stops and destination activities for ${context.constraints.destinationName} are already in your plan, so "${targetDay.stops[targetStopIdx]!.title}" was not replaced with a duplicate.`,
          changeNotes: [
            "Remove a stop first or configure a live AI key for open-ended local suggestions.",
          ],
          days: cloneCurrentDays(),
        };
      }

      const oldStop = targetDay.stops[targetStopIdx]!;
      targetDay.stops[targetStopIdx] = {
        timeSlot: oldStop.timeSlot,
        curatedSpotSlug: nextPick.item.slug,
        title: nextPick.item.title,
        notes: nextPick.item.notes,
        isUnverified: nextPick.item.isUnverified,
      };
      changeNotes.push(
        `Day ${targetDay.dayNumber}: replaced "${oldStop.title}" with "${nextPick.item.title}"${nextPick.item.isUnverified ? " (unverified recommendation)" : ""}.`
      );
      return {
        summary: changeNotes.join(" "),
        changeNotes,
        days: daysWorking,
      };
    }

    // 4. PACE / STOP COUNT / ADD / RECOMMEND INTENT
    const stopCountMatch = lower.match(/\b([1-4])\s*stops?\b/);
    const requestedStopCount = stopCountMatch ? Number(stopCountMatch[1]) : null;
    const wantsRelaxed =
      /\b(relax|slow|light|easy|calm|less|trim|reduce|unhurried|decrease|fewer)\b/.test(
        lower
      );
    const wantsMoreOrAdd =
      /\b(more|add|pack|busy|active|full|extra|another|include|increase)\b/.test(lower) ||
      isRecommendNew ||
      requestedStopCount !== null;

    // If user named a specific attraction to add that is ALREADY scheduled anywhere -> explain honestly!
    if (wantsMoreOrAdd) {
      const alreadyInTrip = matchAttractionFromInstruction(
        context.instruction,
        buildScheduledCandidates(new Set(daysWorking.map((d) => d.dayNumber)), false)
      );
      if (alreadyInTrip.status === "unique") {
        return {
          summary: `"${alreadyInTrip.match.title}" is already scheduled on Day ${alreadyInTrip.match.meta.dayNumber}, so no duplicate stop was added.`,
          changeNotes: [
            `Ask to move "${alreadyInTrip.match.title}" to another day or request another unused attraction.`,
          ],
          days: cloneCurrentDays(),
        };
      }
    }

    for (const day of daysWorking) {
      if (!targetDayIndices.has(day.dayNumber)) continue;

      if (
        (wantsRelaxed && day.stops.length > 1 && requestedStopCount === null) ||
        (requestedStopCount !== null && day.stops.length > requestedStopCount)
      ) {
        const targetLen =
          requestedStopCount !== null
            ? requestedStopCount
            : Math.max(1, day.stops.length - 1);
        const trimmed = day.stops.slice(0, targetLen);
        const removedNames = day.stops
          .slice(targetLen)
          .map((s) => s.title)
          .join(", ");
        day.stops = trimmed;
        if (!day.theme.includes("Relaxed")) {
          day.theme = `${day.theme} (Relaxed)`;
        }
        changeNotes.push(
          `Day ${day.dayNumber}: trimmed schedule to ${trimmed.length} stop${trimmed.length === 1 ? "" : "s"} (removed ${removedNames}) for a calmer pace.`
        );
        continue;
      }

      if (wantsMoreOrAdd) {
        const targetCount = Math.min(3, requestedStopCount ?? day.stops.length + 1);
        const addedNames: string[] = [];
        while (day.stops.length < targetCount) {
          const picked = pickBestUnused(context.instruction);
          if (picked.status === "ambiguous") {
            return {
              summary: picked.reason,
              changeNotes: [picked.reason],
              days: cloneCurrentDays(),
            };
          }
          if (picked.status === "none") break;
          const usedSlots = new Set(day.stops.map((s) => s.timeSlot));
          const openSlot: "Morning" | "Afternoon" | "Evening" = !usedSlots.has("Evening")
            ? "Evening"
            : !usedSlots.has("Afternoon")
              ? "Afternoon"
              : "Morning";
          day.stops.push({
            timeSlot: openSlot,
            curatedSpotSlug: picked.item.slug,
            title: picked.item.title,
            notes: picked.item.notes,
            isUnverified: picked.item.isUnverified,
          });
          addedNames.push(picked.item.title);
          if (requestedDay === null && addedNames.length >= 1) break;
        }
        if (addedNames.length > 0) {
          changeNotes.push(
            `Day ${day.dayNumber}: added ${addedNames.join(", ")} (${day.stops.length} stops total).`
          );
          if (requestedDay === null) break;
        }
      }
    }

    if (changeNotes.length === 0) {
      return {
        summary: `All ${spots.length} curated stops and destination activities for ${context.constraints.destinationName} are already scheduled, so no duplicate stop was added.`,
        changeNotes: [
          `Every catalog attraction and activity for ${context.constraints.destinationName} is already included across Days 1–${context.currentDays.length}. Remove an existing stop, lower stop count, or connect a live AI key for open-ended local recommendations.`,
        ],
        days: cloneCurrentDays(),
      };
    }

    return {
      summary: changeNotes.join(" "),
      changeNotes: changeNotes.slice(0, 4),
      days: daysWorking,
    };
  }
}
