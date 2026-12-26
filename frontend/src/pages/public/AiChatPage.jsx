import { useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Bot,
  ChevronDown,
  ChevronUp,
  Languages,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { searchService } from "@/services/search.service";
import { LANGUAGE_LABELS } from "@/constants/enums";
import {
  capitalizeWords,
  formatFollowers,
  formatINR,
  getApiErrorMessage,
} from "@/utils/formatters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import CreatorCard from "@/components/cards/CreatorCard";

const STARTER_CARDS = [
  {
    title: "Local Showroom Opening",
    prompt: "Fashion & jewelry creators in Surat for store visit under 15k",
    tag: "English",
  },
  {
    title: "Tech Product Launch",
    prompt: "Verified tech YouTubers in Mumbai or Bengaluru with 50k+ followers",
    tag: "Verified",
  },
  {
    title: "Gujlish / Regional Search",
    prompt: "Surat ma jewelry showroom opening mate fashion creator under 15k",
    tag: "Gujlish",
  },
  {
    title: "Cafe & Food Launch",
    prompt: "Food bloggers in Ahmedabad for cafe launch with fast reply",
    tag: "Physical Visit",
  },
];

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 py-1">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="h-2 w-2 rounded-full bg-violet-400"
          animate={{ opacity: [0.3, 1, 0.3], y: [0, -4, 0] }}
          transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.16 }}
        />
      ))}
    </div>
  );
}

function ExtractedFilterChips({ extracted }) {
  if (!extracted) return null;
  const pills = [];
  if (extracted.city) pills.push(`City: ${capitalizeWords(extracted.city)}`);
  if (extracted.promotionMode) {
    pills.push(
      extracted.promotionMode === "PHYSICAL_VISIT"
        ? "Physical Visit"
        : "Online Only"
    );
  }
  if (extracted.maxPriceINR) {
    pills.push(`Under ${formatINR(extracted.maxPriceINR)}`);
  }
  if (extracted.minFollowers) {
    pills.push(`${formatFollowers(extracted.minFollowers)}+ reach`);
  }
  if (extracted.verifiedOnly) pills.push("Verified only");
  if (extracted.fastRespondersOnly) pills.push("Replies ≤ 24h");

  if (pills.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5">
      {pills.map((pill) => (
        <Badge key={pill} variant="secondary" className="text-[11px]">
          {pill}
        </Badge>
      ))}
    </div>
  );
}

function TranslatedPill({ language }) {
  const [expanded, setExpanded] = useState(false);
  if (!language?.wasTranslated) return null;

  const label =
    LANGUAGE_LABELS[language.detectedLanguage] ||
    language.detectedLanguage?.toUpperCase() ||
    "Regional Language";

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/25 bg-violet-500/12 px-2.5 py-0.5 text-[11px] font-medium text-violet-600 dark:text-violet-300 transition-colors hover:bg-violet-500/20"
      >
        <Languages className="h-3 w-3" />
        <span>Translated from {label}</span>
        {expanded ? (
          <ChevronUp className="h-3 w-3" />
        ) : (
          <ChevronDown className="h-3 w-3" />
        )}
      </button>
      {expanded && language.translatedQuery && (
        <p className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">English query: </span>
          {language.translatedQuery}
        </p>
      )}
    </div>
  );
}

export default function AiChatPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialMessagesFromWidget = Array.isArray(location.state?.messages)
    ? location.state.messages.filter((m) => m.id !== "welcome")
    : [];

  const [messages, setMessages] = useState(initialMessagesFromWidget);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);
  const ranInitialQueryRef = useRef(false);

  const runSearch = async (queryText) => {
    const clean = queryText.trim();
    if (clean.length < 2 || loading) return;

    setMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, role: "user", text: clean },
    ]);
    setInput("");
    setLoading(true);

    try {
      const data = await searchService.chatSearch({ query: clean, limit: 8 });
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          text: data?.assistantMessage || "Here are the matching creators.",
          influencers: data?.influencers || [],
          extractedFilters: data?.extractedFilters || null,
          language: data?.meta?.language || null,
          guardrailCategory: data?.meta?.guardrailCategory || null,
          matched: Boolean(data?.matched),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: "assistant",
          text: getApiErrorMessage(err, "AI search failed. Please try again."),
          influencers: [],
          matched: false,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const urlQuery = searchParams.get("q");
    if (urlQuery && !ranInitialQueryRef.current) {
      ranInitialQueryRef.current = true;
      runSearch(urlQuery);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch(input);
  };

  const handleNewChat = () => {
    setMessages([]);
    setInput("");
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col bg-background">
      {/* Workspace Header */}
      <div className="flex items-center justify-between gap-3 border-b border-border bg-card/50 px-4 py-3 backdrop-blur-sm sm:px-6">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
            <Bot className="h-4 w-4" />
          </div>
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h1 className="truncate font-heading text-sm font-semibold text-foreground sm:text-base">
              AI Creator Assistant
            </h1>
            <Badge variant="ai">Multilingual RAG</Badge>
          </div>
        </div>

        <Button variant="outline" size="sm" onClick={handleNewChat}>
          <Plus className="h-3.5 w-3.5" />
          New Chat
        </Button>
      </div>

      {/* Main Message Area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-4xl">
          {messages.length === 0 ? (
            <div className="flex min-h-[55vh] flex-col items-center justify-center text-center space-y-8 py-8">
              <div className="space-y-4">
                <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white ai-glow">
                  <Sparkles className="h-8 w-8" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                    Who do you want to collaborate with?
                  </h2>
                  <p className="mx-auto max-w-lg text-sm text-muted-foreground">
                    Describe your campaign in English, Hindi, Gujarati, or Hinglish.
                    I only return real, verified creators from our live database.
                  </p>
                </div>
              </div>

              <div className="grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
                {STARTER_CARDS.map((card) => (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => runSearch(card.prompt)}
                    className="group rounded-2xl border border-border bg-card p-4 text-left transition-all hover:-translate-y-0.5 hover:border-violet-500/40 hover:bg-muted/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-heading text-sm font-semibold text-foreground group-hover:text-primary">
                        {card.title}
                      </span>
                      <Badge variant="secondary" className="text-[10px]">
                        {card.tag}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      “{card.prompt}”
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-8 pb-6">
              {messages.map((msg) => {
                if (msg.role === "user") {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-gradient-to-br from-indigo-500 to-indigo-600 px-4 py-3 text-sm leading-relaxed text-white shadow-md shadow-indigo-500/20">
                        {msg.text}
                      </div>
                    </div>
                  );
                }

                const isBlocked =
                  msg.guardrailCategory && msg.guardrailCategory !== "ON_TOPIC";

                return (
                  <div key={msg.id} className="space-y-4">
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-500 dark:text-violet-300">
                        {isBlocked ? (
                          <ShieldAlert className="h-4 w-4 text-amber-400" />
                        ) : (
                          <Bot className="h-4 w-4" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-3">
                        <div className="rounded-2xl rounded-tl-sm border border-border bg-card px-4 py-3.5 text-sm leading-relaxed text-text-secondary">
                          <p>{msg.text}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <TranslatedPill language={msg.language} />
                          <ExtractedFilterChips extracted={msg.extractedFilters} />
                        </div>
                      </div>
                    </div>

                    {msg.influencers?.length > 0 && (
                      <div className="grid grid-cols-1 gap-4 pl-0 sm:pl-11 md:grid-cols-2">
                        {msg.influencers.map((inf) => (
                          <CreatorCard
                            key={inf._id}
                            influencer={inf}
                            showMatchReason
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {loading && (
                <div className="flex items-start gap-3">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div className="rounded-2xl border border-border bg-card px-4 py-2.5">
                    <TypingIndicator />
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>
          )}
        </div>
      </div>

      {/* Sticky Bottom Composer */}
      <div className="border-t border-border bg-card/80 px-4 py-3.5 backdrop-blur-xl sm:px-6">
        <form
          onSubmit={handleSubmit}
          className="mx-auto flex max-w-3xl items-center gap-2.5 rounded-2xl border border-border bg-inset p-1.5 shadow-sm focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/20"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
            placeholder="Ask in English, Hindi, Gujarati, or Hinglish..."
            className="h-10 border-0 bg-transparent px-3 shadow-none focus-visible:ring-0"
          />
          <Button
            type="submit"
            variant="ai"
            size="lg"
            disabled={loading || input.trim().length < 2}
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
