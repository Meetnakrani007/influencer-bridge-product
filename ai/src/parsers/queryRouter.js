const COMPLEXITY_KEYWORDS = [
  "compare",
  "comparison",
  "best strategy",
  "strategy",
  "recommend between",
  "which is better",
  "why should i",
  "pros and cons",
  "campaign plan",
  "split budget",
];

/**
 * 3-Tier Adaptive Query Router:
 * - TIER_0_BLOCKED: Rejected by intentGuard (0 DB, 0 LLM)
 * - TIER_1_DETERMINISTIC: Standard structured/semantic discovery (0 LLM)
 * - TIER_2_LLM_ESCALATION: High-complexity comparison/strategy brief (LLM only if AI_PROVIDER is hybrid/openai)
 */
export function routeQuery({ query, guardResult, extractedFilters }) {
  if (!guardResult.allowed) {
    return {
      routingTier: "TIER_0_BLOCKED",
      escalationEligible: false,
      reason: guardResult.guardrailCategory,
    };
  }

  const lower = String(query || "").toLowerCase();
  const wordCount = lower.split(/\s+/).filter(Boolean).length;

  const hasComplexityKeyword = COMPLEXITY_KEYWORDS.some((kw) =>
    lower.includes(kw)
  );
  const filterCoverageCount = Object.keys(extractedFilters || {}).filter(
    (k) => k !== "requestedCity"
  ).length;
  const isLongLowCoverage = wordCount > 18 && filterCoverageCount <= 1;

  if (hasComplexityKeyword || isLongLowCoverage) {
    return {
      routingTier: "TIER_2_LLM_ESCALATION",
      escalationEligible: true,
      reason: hasComplexityKeyword
        ? "COMPLEX_COMPARISON_OR_STRATEGY"
        : "LONG_MULTI_SENTENCE_BRIEF",
    };
  }

  return {
    routingTier: "TIER_1_DETERMINISTIC",
    escalationEligible: false,
    reason: "STANDARD_DISCOVERY",
  };
}
