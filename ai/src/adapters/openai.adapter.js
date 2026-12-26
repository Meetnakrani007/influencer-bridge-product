import { env } from "../config/env.js";
import { LocalTemplateAdapter } from "./localTemplate.adapter.js";
import { buildNoMatchMessage } from "../templates/responseTemplates.js";
import { verifyGroundedResponse } from "./groundingVerifier.js";

const localFallback = new LocalTemplateAdapter();

export class OpenAIAdapter {
  constructor() {
    this.provider = "openai";
  }

  async formatResponse({
    query,
    candidates,
    extractedFilters,
    zeroMatchReason = null,
  }) {
    // Never invoke an LLM when 0 candidates matched
    if (!Array.isArray(candidates) || candidates.length === 0) {
      return {
        provider: "local",
        llmCalled: false,
        assistantMessage: buildNoMatchMessage(extractedFilters, zeroMatchReason),
        influencers: [],
      };
    }

    const localFormatted = await localFallback.formatResponse({
      candidates,
      extractedFilters,
      zeroMatchReason,
    });

    if (!env.OPENAI_API_KEY) {
      return localFormatted;
    }

    const compactContext = candidates.map((c) => ({
      displayName: c.displayName,
      city: c.location?.city,
      niches: c.niches,
      maxFollowers: c.maxFollowers,
      startingPriceINR: c.startingPriceINR,
      promotionModes: c.promotionModes,
      typicalResponseLabel: c.responseStats?.typicalResponseLabel,
    }));

    try {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.2,
          max_tokens: 180,
          messages: [
            {
              role: "system",
              content:
                "You are a strict closed-world matchmaking assistant. Summarize ONLY the provided JSON influencer list in 2-3 concise sentences. NEVER invent names, @handles, emails, phone numbers, or prices not present in the JSON.",
            },
            {
              role: "user",
              content: `Query: ${query}\nMatched Influencers JSON: ${JSON.stringify(compactContext)}`,
            },
          ],
        }),
      });

      if (!response.ok) {
        return localFormatted;
      }

      const json = await response.json();
      const content = json?.choices?.[0]?.message?.content?.trim();
      if (!content) {
        return localFormatted;
      }

      const check = verifyGroundedResponse({
        assistantMessage: content,
        candidates,
      });

      if (!check.verified) {
        console.warn(
          `[GroundingVerifier] Discarded ungrounded LLM output (${check.reason}); falling back to localTemplate.`
        );
        return {
          ...localFormatted,
          llmCalled: true,
        };
      }

      return {
        provider: this.provider,
        llmCalled: true,
        assistantMessage: content,
        influencers: localFormatted.influencers,
      };
    } catch {
      return localFormatted;
    }
  }
}
