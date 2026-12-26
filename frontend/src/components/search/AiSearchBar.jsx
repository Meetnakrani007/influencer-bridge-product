import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Languages,
  Loader2,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { capitalizeWords, formatFollowers, formatINR } from "@/utils/formatters";

const QUICK_PROMPTS = [
  "Fashion & jewelry creators in Surat for showroom visit under 15k",
  "Verified tech YouTubers in Mumbai or Bengaluru with 50k+ followers",
  "Surat ma jewelry showroom opening mate fashion creator under 15k",
  "Food bloggers in Ahmedabad for cafe launch with fast reply",
];

const LANG_NAMES = {
  gu: "Gujarati",
  hi: "Hindi",
  hinglish: "Hinglish",
  gujlish: "Gujlish",
  mr: "Marathi",
  ta: "Tamil",
  te: "Telugu",
  bn: "Bengali",
  es: "Spanish",
  fr: "French",
  de: "German",
};

export default function AiSearchBar({
  query,
  onQueryChange,
  onSearch,
  onReset,
  loading,
  aiResult,
}) {
  const [showTranslated, setShowTranslated] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!query.trim() || query.trim().length < 2) return;
    onSearch(query.trim());
  };

  const langMeta = aiResult?.meta?.language;
  const extracted = aiResult?.extractedFilters || {};
  const isBlocked =
    aiResult?.meta?.guardrailCategory &&
    aiResult.meta.guardrailCategory !== "ON_TOPIC";

  const extractedPills = [];
  if (extracted.city) extractedPills.push(`City: ${capitalizeWords(extracted.city)}`);
  if (extracted.promotionMode) {
    extractedPills.push(
      extracted.promotionMode === "PHYSICAL_VISIT" ? "Physical Visit" : "Online"
    );
  }
  if (extracted.maxPriceINR) {
    extractedPills.push(`Under ${formatINR(extracted.maxPriceINR)}`);
  }
  if (extracted.minFollowers) {
    extractedPills.push(`${formatFollowers(extracted.minFollowers)}+ followers`);
  }
  if (extracted.verifiedOnly) extractedPills.push("Verified only");
  if (extracted.fastRespondersOnly) extractedPills.push("Fast responders");

  return (
    <div className="space-y-3">
      <form
        onSubmit={handleSubmit}
        className="relative flex flex-col gap-2 rounded-2xl border border-border bg-white p-2 shadow-sm transition-shadow focus-within:border-primary/40 focus-within:ring-4 focus-within:ring-primary/10 sm:flex-row sm:items-center"
      >
        <div className="flex flex-1 items-center gap-2.5 pl-2.5">
          <Sparkles className="h-5 w-5 shrink-0 text-primary" />
          <Input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search in English, Hindi, Gujarati, or any language — e.g., 'Surat jewelry showroom opening under 15k'"
            className="h-10 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
          />
          {query && (
            <button
              type="button"
              onClick={onReset}
              className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Clear AI search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <Button
          type="submit"
          disabled={loading || query.trim().length < 2}
          className="h-10 rounded-xl px-5 shrink-0"
        >
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Matching...
            </>
          ) : (
            <>
              <Search className="mr-2 h-4 w-4" />
              AI Match
            </>
          )}
        </Button>
      </form>

      {/* Quick Prompt Chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-medium text-muted-foreground mr-1">
          Try:
        </span>
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => {
              onQueryChange(prompt);
              onSearch(prompt);
            }}
            className="rounded-full border border-border bg-white px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-foreground"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* AI Match Summary / Guardrail Card */}
      {aiResult && (
        <div
          className={`rounded-xl border p-4 transition-all ${
            !aiResult.matched
              ? isBlocked
                ? "border-amber-200 bg-amber-50/70"
                : "border-border bg-white"
              : "border-indigo-200/80 bg-indigo-50/40"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 flex-1 min-w-[220px]">
              {!aiResult.matched && isBlocked ? (
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              ) : (
                <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              )}
              <div className="space-y-2">
                <p className="text-sm leading-relaxed text-foreground">
                  {aiResult.assistantMessage}
                </p>

                <div className="flex flex-wrap items-center gap-1.5">
                  {langMeta?.wasTranslated && (
                    <button
                      type="button"
                      onClick={() => setShowTranslated((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-2.5 py-0.5 text-xs font-medium text-primary hover:bg-indigo-50"
                    >
                      <Languages className="h-3.5 w-3.5" />
                      <span>
                        Translated from{" "}
                        {LANG_NAMES[langMeta.detectedLanguage] ||
                          langMeta.detectedLanguage?.toUpperCase() ||
                          "regional language"}
                      </span>
                      {showTranslated ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                  )}

                  {extractedPills.map((pill) => (
                    <Badge
                      key={pill}
                      variant="secondary"
                      className="bg-white/90 border border-border text-xs font-normal"
                    >
                      {pill}
                    </Badge>
                  ))}
                </div>

                {langMeta?.wasTranslated &&
                  showTranslated &&
                  langMeta.translatedQuery && (
                    <p className="rounded-lg border border-indigo-100 bg-white px-3 py-1.5 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        English query:{" "}
                      </span>
                      {langMeta.translatedQuery}
                    </p>
                  )}
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onReset}
              className="shrink-0 bg-white"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              {aiResult.matched ? "Exit AI Mode" : "Reset & Browse All Creators"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
