import { env } from "../config/env.js";
import { LocalTemplateAdapter } from "./localTemplate.adapter.js";
import { OpenAIAdapter } from "./openai.adapter.js";

const localAdapter = new LocalTemplateAdapter();
const openaiAdapter = new OpenAIAdapter();

/**
 * Selects response adapter based on AI_PROVIDER and routingTier:
 * - "local": always LocalTemplateAdapter (₹0 LLM)
 * - "hybrid": OpenAIAdapter ONLY for TIER_2_LLM_ESCALATION (when OPENAI_API_KEY is set), else LocalTemplateAdapter
 * - "openai": OpenAIAdapter when OPENAI_API_KEY is set
 */
export function getResponseAdapter(routingTier = "TIER_1_DETERMINISTIC") {
  if (env.AI_PROVIDER === "local" || !env.OPENAI_API_KEY) {
    return localAdapter;
  }

  if (env.AI_PROVIDER === "hybrid") {
    return routingTier === "TIER_2_LLM_ESCALATION"
      ? openaiAdapter
      : localAdapter;
  }

  if (env.AI_PROVIDER === "openai") {
    return openaiAdapter;
  }

  return localAdapter;
}
