export interface AttractionMatchCandidate<T = unknown> {
  id: string;
  slug?: string | null;
  title: string;
  dayNumber?: number;
  meta: T;
}

export type AttractionMatchOutcome<T = unknown> =
  | {
      status: "unique";
      match: AttractionMatchCandidate<T>;
      tier: "id" | "exact_name" | "distinctive" | "generic";
    }
  | {
      status: "ambiguous";
      candidates: Array<AttractionMatchCandidate<T>>;
      reason: string;
    }
  | {
      status: "none";
    };

/**
 * Generic attraction descriptors/suffixes that must never uniquely identify a stop
 * when multiple stops in a destination or trip share that descriptor.
 */
export const GENERIC_ATTRACTION_NOUNS = new Set([
  "monastery",
  "gompa",
  "stupa",
  "temple",
  "shrine",
  "mandir",
  "church",
  "mosque",
  "dargah",
  "gurudwara",
  "fort",
  "palace",
  "mahal",
  "haveli",
  "lake",
  "tal",
  "sarovar",
  "reservoir",
  "waterfall",
  "falls",
  "cascade",
  "cascades",
  "river",
  "ghat",
  "beach",
  "island",
  "coast",
  "bay",
  "point",
  "viewpoint",
  "peak",
  "hill",
  "hills",
  "valley",
  "pass",
  "park",
  "garden",
  "gardens",
  "sanctuary",
  "reserve",
  "forest",
  "national",
  "zoo",
  "museum",
  "gallery",
  "institute",
  "market",
  "bazaar",
  "street",
  "road",
  "bridge",
  "dam",
  "cave",
  "caves",
  "rock",
  "ruins",
  "complex",
  "memorial",
  "tower",
  "center",
  "centre",
  "heritage",
  "walk",
  "drive",
  "tour",
]);

const INSTRUCTION_STOP_WORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "of",
  "in",
  "on",
  "at",
  "to",
  "from",
  "into",
  "onto",
  "for",
  "with",
  "by",
  "near",
  "make",
  "swap",
  "replace",
  "substitute",
  "change",
  "remove",
  "delete",
  "drop",
  "skip",
  "omit",
  "clear",
  "take",
  "out",
  "add",
  "recommend",
  "suggest",
  "move",
  "reorder",
  "rearrange",
  "reschedule",
  "shift",
  "reverse",
  "earlier",
  "later",
  "more",
  "less",
  "fewer",
  "increase",
  "decrease",
  "trim",
  "reduce",
  "relax",
  "relaxed",
  "slower",
  "slow",
  "light",
  "easy",
  "calm",
  "unhurried",
  "busy",
  "active",
  "pack",
  "full",
  "extra",
  "another",
  "include",
  "trip",
  "plan",
  "stop",
  "stops",
  "day",
  "days",
  "morning",
  "afternoon",
  "evening",
  "visit",
  "place",
  "places",
  "spot",
  "spots",
  "attraction",
  "attractions",
  "schedule",
  "pace",
  "travel",
  "local",
  "new",
  "other",
  "beyond",
  "please",
  "instead",
  "current",
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "last",
  "final",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "all",
]);

export function normalizeAttractionText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function hasWholePhrase(normalizedHaystack: string, normalizedNeedle: string): boolean {
  if (!normalizedNeedle) return false;
  return ` ${normalizedHaystack} `.includes(` ${normalizedNeedle} `);
}

export function splitQueryTokens(text: string): {
  distinctive: string[];
  generic: string[];
} {
  const tokens = normalizeAttractionText(text)
    .split(" ")
    .filter((t) => t.length >= 2 && !INSTRUCTION_STOP_WORDS.has(t));

  const distinctive: string[] = [];
  const generic: string[] = [];
  for (const tok of tokens) {
    if (GENERIC_ATTRACTION_NOUNS.has(tok)) {
      generic.push(tok);
    } else {
      distinctive.push(tok);
    }
  }
  return { distinctive, generic };
}

function formatCandidateList<T>(candidates: Array<AttractionMatchCandidate<T>>): string {
  const uniqueLabels: string[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    const label = c.dayNumber ? `${c.title} (Day ${c.dayNumber})` : c.title;
    if (!seen.has(label)) {
      seen.add(label);
      uniqueLabels.push(label);
    }
  }
  return uniqueLabels.slice(0, 6).join(", ");
}

/**
 * Reusable destination-independent attraction matcher.
 * Strict precedence:
 *   1. Exact attraction slug / ID
 *   2. Exact normalized full attraction name
 *   3. Unique distinctive non-generic identifier overlap (requires >=1 distinctive token match)
 *   4. Pure generic-noun resolution ONLY when unambiguous (asks clarification if >=2 share e.g. "Monastery")
 */
export function matchAttractionFromInstruction<T>(
  instruction: string,
  candidates: Array<AttractionMatchCandidate<T>>
): AttractionMatchOutcome<T> {
  if (candidates.length === 0) return { status: "none" };

  const normQuery = normalizeAttractionText(instruction);
  const { distinctive: queryDistinctive, generic: queryGeneric } =
    splitQueryTokens(instruction);

  // Tier 1: Exact slug / unique ID match
  const rawLower = instruction.toLowerCase();
  const idMatches = candidates.filter(
    (c) =>
      (c.slug && c.slug.length >= 3 && rawLower.includes(c.slug.toLowerCase())) ||
      (c.id.length >= 8 && rawLower.includes(c.id.toLowerCase()))
  );
  if (idMatches.length === 1) {
    return { status: "unique", match: idMatches[0]!, tier: "id" };
  }
  if (idMatches.length > 1) {
    return {
      status: "ambiguous",
      candidates: idMatches,
      reason: `Multiple stops matched that ID (${formatCandidateList(idMatches)}). Please specify one.`,
    };
  }

  // Tier 2: Exact normalized full attraction name
  const exactNameMatches = candidates.filter((c) => {
    const normTitle = normalizeAttractionText(c.title);
    return normTitle.length >= 3 && hasWholePhrase(normQuery, normTitle);
  });
  if (exactNameMatches.length > 0) {
    const maxLen = Math.max(
      ...exactNameMatches.map((c) => normalizeAttractionText(c.title).length)
    );
    const longest = exactNameMatches.filter(
      (c) => normalizeAttractionText(c.title).length === maxLen
    );
    if (longest.length === 1) {
      return { status: "unique", match: longest[0]!, tier: "exact_name" };
    }
    return {
      status: "ambiguous",
      candidates: longest,
      reason: `Multiple matching stops found (${formatCandidateList(longest)}). Specify which Day to update.`,
    };
  }

  // Tier 3: Distinctive non-generic token match (ignores bare generic nouns like Monastery/Temple/Lake/Fort/Falls)
  if (queryDistinctive.length > 0) {
    const scoredDistinctive = candidates
      .map((c) => {
        const candTokens = splitQueryTokens(c.title);
        if (candTokens.distinctive.length === 0)
          return { candidate: c, score: 0, dHits: 0 };

        let dHits = 0;
        for (const qt of queryDistinctive) {
          const hit = candTokens.distinctive.some(
            (ct) => ct === qt || (qt.length >= 4 && ct.length >= 4 && ct.includes(qt))
          );
          if (hit) dHits += 1;
        }
        if (dHits === 0) return { candidate: c, score: 0, dHits: 0 };

        // Penalize candidates missing other distinctive tokens requested when a fuller candidate exists
        const gHits = queryGeneric.filter((qg) => candTokens.generic.includes(qg)).length;
        const coverage = dHits / candTokens.distinctive.length;
        const score = Math.round(dHits * 100 + coverage * 50 + gHits * 10);
        return { candidate: c, score, dHits };
      })
      .filter((x) => x.score > 0);

    if (scoredDistinctive.length > 0) {
      const topScore = Math.max(...scoredDistinctive.map((x) => x.score));
      const winners = scoredDistinctive
        .filter((x) => x.score === topScore)
        .map((x) => x.candidate);

      if (winners.length === 1) {
        return { status: "unique", match: winners[0]!, tier: "distinctive" };
      }

      const distinctWinnerTitles = new Set(
        winners.map((w) => normalizeAttractionText(w.title))
      );
      if (distinctWinnerTitles.size > 1) {
        return {
          status: "ambiguous",
          candidates: winners,
          reason: `That name matches multiple attractions: ${formatCandidateList(winners)}. Please name the exact attraction you meant.`,
        };
      }

      // Same attraction appearing on multiple days (rare edge) -> ask which Day
      return {
        status: "ambiguous",
        candidates: winners,
        reason: `Matching attraction appears on multiple days (${formatCandidateList(winners)}). Please include a Day number.`,
      };
    }

    // User provided distinctive identifiers that did NOT match any candidate -> do not fall back to generic nouns!
    return { status: "none" };
  }

  // Tier 4: Query had ONLY generic nouns (e.g. "remove monastery" / "move lake to evening")
  if (queryGeneric.length > 0) {
    const genericMatches = candidates.filter((c) => {
      const candTokens = splitQueryTokens(c.title);
      return queryGeneric.some((qg) => candTokens.generic.includes(qg));
    });

    if (genericMatches.length === 1) {
      return { status: "unique", match: genericMatches[0]!, tier: "generic" };
    }
    if (genericMatches.length > 1) {
      return {
        status: "ambiguous",
        candidates: genericMatches,
        reason: `Multiple attractions match "${queryGeneric.join(" ")}": ${formatCandidateList(genericMatches)}. Please specify the exact stop name.`,
      };
    }
  }

  return { status: "none" };
}

/**
 * Extracts an explicit requested day number (digits or ordinals) dynamically for any trip length.
 */
export function extractRequestedDayNumber(
  instruction: string,
  totalDays: number
): number | null {
  const lower = instruction.toLowerCase();
  const wordOrdinals: Record<string, number> = {
    first: 1,
    one: 1,
    second: 2,
    two: 2,
    third: 3,
    three: 3,
    fourth: 4,
    four: 4,
    fifth: 5,
    five: 5,
    sixth: 6,
    six: 6,
    seventh: 7,
    seven: 7,
    eighth: 8,
    eight: 8,
    last: totalDays,
    final: totalDays,
  };

  const dayDigitMatch = lower.match(/\bday\s*(\d{1,2})\b/);
  if (dayDigitMatch) return Number(dayDigitMatch[1]);

  const dayWordMatch = lower.match(
    /\b(?:day\s+(one|two|three|four|five|six|seventh|seven|eight)|(first|second|third|fourth|fifth|sixth|seventh|eighth|last|final)\s+day)\b/
  );
  if (dayWordMatch) {
    const key = (dayWordMatch[1] ?? dayWordMatch[2] ?? "").toLowerCase();
    return wordOrdinals[key] ?? null;
  }
  return null;
}
