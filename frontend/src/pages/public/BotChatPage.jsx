import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  Bot,
  MapPin,
  Plus,
  Send,
  Store,
  User,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { searchService } from "@/services/search.service";
import { collaborationService } from "@/services/collaboration.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import CreatorCard from "@/components/cards/CreatorCard";

const QUICK_TIPS = [
  {
    icon: MapPin,
    title: "Mention city & budget",
    desc: "Add your city and target ₹ budget for accurate local matches.",
  },
  {
    icon: Store,
    title: "Specify campaign mode",
    desc: "Note if you want a physical store visit, event, or online reel.",
  },
];

function formatBubbleTime(timestamp) {
  const date = timestamp ? new Date(timestamp) : new Date();
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 px-1 py-1">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="h-2 w-2 rounded-full bg-indigo-400"
          animate={{ opacity: [0.3, 1, 0.3], y: [0, -4, 0] }}
          transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.16 }}
        />
      ))}
    </div>
  );
}

export default function BotChatPage() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialMessagesFromWidget = Array.isArray(location.state?.messages)
    ? location.state.messages.filter((m) => m.id !== "welcome")
    : [];

  const [messages, setMessages] = useState(initialMessagesFromWidget);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [savedIds, setSavedIds] = useState(new Set());
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const endRef = useRef(null);
  const scrollRef = useRef(null);
  const ranInitialQueryRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated) {
      setSavedIds(new Set());
      return;
    }
    let active = true;
    collaborationService
      .listSaved({ page: 1, limit: 50 })
      .then((data) => {
        if (!active) return;
        setSavedIds(
          new Set(
            (data?.items || [])
              .map((entry) => entry?.influencer?._id || entry?._id)
              .filter(Boolean)
          )
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const handleToggleSave = async (influencerId) => {
    if (!isAuthenticated) {
      toast("Log in to bookmark creators");
      return;
    }
    const wasSaved = savedIds.has(influencerId);
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (wasSaved) next.delete(influencerId);
      else next.add(influencerId);
      return next;
    });
    try {
      const res = await collaborationService.toggleSaved(influencerId);
      window.dispatchEvent(new CustomEvent("ib:saved-updated"));
      toast.success(res?.saved ? "Creator saved" : "Removed from saved");
    } catch (err) {
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (wasSaved) next.add(influencerId);
        else next.delete(influencerId);
        return next;
      });
      toast.error(getApiErrorMessage(err, "Could not update bookmark"));
    }
  };

  const runSearch = async (queryText) => {
    const clean = queryText.trim();
    if (!isAuthenticated || clean.length < 2 || loading) return;

    setMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, role: "user", text: clean, createdAt: Date.now() },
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
          text:
            data?.assistantMessage ||
            "I could not find any registered creators matching those exact details. Try adjusting your city, budget, or browse all creators.",
          createdAt: Date.now(),
          influencers: data?.influencers || [],
          matched: Boolean(data?.matched),
          showExploreLink: Boolean(data?.showExploreLink),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: "assistant",
          text: getApiErrorMessage(
            err,
            "I could not complete that search right now. Please try again."
          ),
          createdAt: Date.now(),
          influencers: [],
          matched: false,
          showExploreLink: false,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    const urlQuery = searchParams.get("q");
    if (urlQuery && !ranInitialQueryRef.current) {
      ranInitialQueryRef.current = true;
      runSearch(urlQuery);
      setSearchParams({}, { replace: true });
    }
  }, [isAuthenticated, searchParams, setSearchParams]);

  useEffect(() => {
    if (isAuthenticated) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, loading, isAuthenticated]);

  const handleChatScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 120);
  };

  const scrollToLatest = () => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch(input);
  };

  const handleNewChat = () => {
    setMessages([]);
    setInput("");
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 space-y-4">
        <Skeleton className="mx-auto h-16 w-16 rounded-2xl" />
        <Skeleton className="mx-auto h-6 w-56" />
        <Skeleton className="mx-auto h-24 w-full rounded-2xl" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-border bg-card p-8 text-center shadow-xl shadow-black/15">
          <div className="ai-glow mx-auto flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
            <Bot className="h-8 w-8" />
          </div>

          <div className="space-y-2">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
              Sign in to use BridgeBot
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Create a free account or sign in to chat with BridgeBot and get
              instant creator recommendations.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Link
              to="/login"
              state={{ from: { pathname: "/bot" } }}
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              Sign In
            </Link>
            <Link
              to="/register"
              state={{ from: { pathname: "/bot" } }}
              className={buttonVariants({ variant: "primary", size: "lg" })}
            >
              Create Free Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      {/* Pinned Workspace Header */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card/50 px-4 py-3 backdrop-blur-sm sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
            <Bot className="h-4 w-4" />
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="truncate font-heading text-sm font-semibold text-foreground sm:text-base">
              BridgeBot
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Online
            </span>
          </div>
        </div>

        <Button variant="outline" size="sm" onClick={handleNewChat}>
          <Plus className="h-3.5 w-3.5" />
          New Chat
        </Button>
      </div>

      {/* Main Scrollable Message Stream */}
      <div className="relative flex-1 min-h-0">
        <div
          ref={scrollRef}
          onScroll={handleChatScroll}
          className="h-full overflow-y-auto overscroll-contain scroll-smooth px-4 py-6 sm:px-6"
        >
        <div className="mx-auto max-w-4xl">
          {messages.length === 0 ? (
            <div className="flex min-h-[52vh] flex-col items-center justify-center space-y-8 py-8 text-center">
              <div className="space-y-4">
                <div className="ai-glow mx-auto flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
                  <Bot className="h-8 w-8" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                    Ask BridgeBot anything about creators
                  </h2>
                  <p className="mx-auto max-w-md text-sm text-muted-foreground">
                    Describe the creator or promotion you have in mind, and I&apos;ll
                    find registered profiles from our directory.
                  </p>
                </div>
              </div>

              {/* Minimal 3-Item Quick Tips Strip */}
              <div className="w-full max-w-3xl space-y-3.5 rounded-2xl border border-border bg-card/70 p-5 text-left">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Quick tips for BridgeBot
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {QUICK_TIPS.map((tip) => {
                    const Icon = tip.icon;
                    return (
                      <div key={tip.title} className="flex items-start gap-2.5">
                        <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-xs font-semibold text-foreground">
                            {tip.title}
                          </p>
                          <p className="text-[11px] leading-relaxed text-muted-foreground">
                            {tip.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6 pb-6">
              {messages.map((msg) => {
                if (msg.role === "user") {
                  return (
                    <div key={msg.id} className="flex flex-col items-end gap-1">
                      <div className="flex w-full items-end justify-end gap-2.5">
                        <div className="w-fit max-w-[80%] rounded-2xl rounded-br-sm bg-gradient-to-br from-indigo-500 to-indigo-600 px-4 py-2.5 text-sm leading-relaxed text-white shadow-md shadow-indigo-500/20">
                          {msg.text}
                        </div>
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
                          <User className="h-4 w-4" />
                        </div>
                      </div>
                      <span className="pr-10 text-[11px] text-muted-foreground tabular-nums">
                        {formatBubbleTime(msg.createdAt)}
                      </span>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="space-y-4">
                    <div className="flex flex-col items-start gap-1">
                      <div className="flex w-full items-end gap-2.5">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/20 to-violet-500/20 text-indigo-400">
                          <Bot className="h-4 w-4" />
                        </div>
                        <div className="w-fit max-w-[80%] space-y-2 rounded-2xl rounded-bl-sm border border-border bg-card px-4 py-3 text-sm leading-relaxed text-text-secondary">
                          <p>{msg.text}</p>

                          {msg.showExploreLink === true && (
                            <div>
                              <Link
                                to="/explore"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                              >
                                Browse All Creators →
                              </Link>
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="pl-10 text-[11px] text-muted-foreground tabular-nums">
                        {formatBubbleTime(msg.createdAt)}
                      </span>
                    </div>

                    {msg.influencers?.length > 0 && (
                      <div className="grid grid-cols-1 gap-4 pl-0 sm:pl-10 md:grid-cols-2">
                        {msg.influencers.map((inf) => (
                          <CreatorCard
                            key={inf._id}
                            influencer={inf}
                            isSaved={savedIds.has(inf._id)}
                            onToggleSave={handleToggleSave}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {loading && (
                <div className="flex items-end gap-2.5">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/20 to-violet-500/20 text-indigo-400">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div className="w-fit rounded-2xl rounded-bl-sm border border-border bg-card px-4 py-2.5">
                    <TypingIndicator />
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>
          )}
        </div>
        </div>

        <AnimatePresence>
          {showScrollBottom && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 10, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.94 }}
              transition={{ duration: 0.16 }}
              onClick={scrollToLatest}
              className="absolute bottom-4 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-indigo-400/35 bg-card/95 px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-lg shadow-black/30 backdrop-blur-md transition-colors hover:border-indigo-400/60 hover:bg-indigo-500/20"
            >
              <ArrowDown className="h-3.5 w-3.5 text-indigo-400" />
              <span>Latest messages</span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Prominent Pinned Bottom Composer */}
      <div className="shrink-0 border-t border-border bg-card/80 px-4 py-3.5 backdrop-blur-xl sm:px-6">
        <form
          onSubmit={handleSubmit}
          className="mx-auto flex max-w-3xl items-center gap-2.5 rounded-2xl border border-border bg-inset p-1.5 shadow-sm focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/20"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
            placeholder="Message BridgeBot..."
            className="h-11 border-0 bg-transparent px-3 shadow-none focus-visible:ring-0"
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
