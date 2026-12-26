import {
  buildGroundedMatchSummary,
  buildNoMatchMessage,
} from "../templates/responseTemplates.js";

function buildMatchReason(doc, extractedFilters = {}) {
  const parts = [];

  if (doc.location?.city) {
    const cityLabel =
      doc.location.city.charAt(0).toUpperCase() + doc.location.city.slice(1);
    parts.push(`Matches ${cityLabel}`);
  }

  if (Array.isArray(doc.niches) && doc.niches.length > 0) {
    parts.push(doc.niches.slice(0, 3).join("/"));
  }

  if (
    extractedFilters.promotionMode === "PHYSICAL_VISIT" ||
    (Array.isArray(doc.promotionModes) &&
      doc.promotionModes.includes("PHYSICAL_VISIT"))
  ) {
    parts.push("Available for Physical Visit");
  } else if (
    Array.isArray(doc.promotionModes) &&
    doc.promotionModes.includes("ONLINE")
  ) {
    parts.push("Available for Online Promotion");
  }

  if (typeof doc.vectorScore === "number") {
    const pct = Math.min(100, Math.max(0, Math.round(doc.vectorScore * 100)));
    parts.push(`${pct}% semantic match`);
  }

  return parts.join(" • ");
}

export class LocalTemplateAdapter {
  constructor() {
    this.provider = "local";
  }

  async formatResponse({ candidates, extractedFilters, zeroMatchReason = null }) {
    if (!Array.isArray(candidates) || candidates.length === 0) {
      return {
        provider: this.provider,
        llmCalled: false,
        assistantMessage: buildNoMatchMessage(extractedFilters, zeroMatchReason),
        influencers: [],
      };
    }

    const influencers = candidates.map((doc) => ({
      ...doc,
      matchReason: buildMatchReason(doc, extractedFilters),
    }));

    return {
      provider: this.provider,
      llmCalled: false,
      assistantMessage: buildGroundedMatchSummary(candidates, extractedFilters),
      influencers,
    };
  }
}
