/**
 * Strict closed-world zero-match fallback message (never invents profiles).
 * @param {object} extractedFilters
 * @returns {string}
 */
export function buildNoMatchMessage(extractedFilters = {}, zeroMatchReason = null) {
  void extractedFilters;
  void zeroMatchReason;
  return "I could not find any registered creators matching those exact details. Try adjusting your city, budget, or browse all creators.";
}

/**
 * Grounded match summary referencing ONLY fields present in retrieved MongoDB documents.
 * @param {Array<object>} candidates
 * @param {object} extractedFilters
 * @returns {string}
 */
export function buildGroundedMatchSummary(candidates, extractedFilters = {}) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return buildNoMatchMessage(extractedFilters);
  }

  const cities = Array.from(
    new Set(
      candidates.map((c) => c.location?.city).filter(Boolean)
    )
  ).slice(0, 3);

  const niches = Array.from(
    new Set(
      candidates.flatMap((c) => (Array.isArray(c.niches) ? c.niches : []))
    )
  ).slice(0, 4);

  const followerCounts = candidates
    .map((c) => c.maxFollowers)
    .filter((n) => typeof n === "number" && n > 0);
  const minF = followerCounts.length > 0 ? Math.min(...followerCounts) : null;
  const maxF = followerCounts.length > 0 ? Math.max(...followerCounts) : null;

  const responseLabels = Array.from(
    new Set(
      candidates
        .map((c) => c.responseStats?.typicalResponseLabel)
        .filter((lbl) => lbl && lbl !== "New on platform")
    )
  ).slice(0, 2);

  const countWord = candidates.length === 1 ? "influencer" : "influencers";
  const cityPart = cities.length > 0 ? ` in ${cities.join(", ")}` : "";
  const nichePart =
    niches.length > 0 ? ` covering ${niches.join(", ")}` : "";
  const reachPart =
    minF !== null && maxF !== null
      ? minF === maxF
        ? ` Reach is around ${maxF.toLocaleString("en-IN")} followers.`
        : ` Reach spans ${minF.toLocaleString("en-IN")} to ${maxF.toLocaleString("en-IN")} followers.`
      : "";
  const speedPart =
    responseLabels.length > 0
      ? ` Responsiveness: ${responseLabels.join("; ")}.`
      : "";

  return `Found ${candidates.length} registered ${countWord}${cityPart}${nichePart}.${reachPart}${speedPart}`.trim();
}
