import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  Bot,
  Lock,
  Plus,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ROLES } from "@/constants/enums";
import { useBridgeBot } from "@/context/BridgeBotContext";
import { collaborationService } from "@/services/collaboration.service";
import { getApiErrorMessage } from "@/utils/formatters";
import BotMessageRenderer from "@/components/BotMessageRenderer";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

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
  const { user, isAuthenticated, isSubscriptionLocked, loading: authLoading } =
    useAuth();
  const { messages, isLoading, sendMessage, clearChat, roleKey, roleConfig } =
    useBridgeBot();

  const [input, setInput] = useState("");
  const [savedIds, setSavedIds] = useState(new Set());
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const endRef = useRef(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (!isAuthenticated || roleKey !== "business") {
      setSavedIds(new Set());
      return;
    }
    let active = true;
    const loadSaved = () => {
      collaborationService
        .listSaved({ page: 1, limit: 50 })
        .then((data) => {
          if (!active) return;
          setSavedIds(
            new Set(
              (data?.items || [])
                .map((entry) => String(entry?.influencer?._id || entry?._id || ""))
                .filter(Boolean)
            )
          );
        })
        .catch(() => {});
    };
    loadSaved();
    window.addEventListener("ib:saved-updated", loadSaved);
    return () => {
      active = false;
      window.removeEventListener("ib:saved-updated", loadSaved);
    };
  }, [isAuthenticated, roleKey]);

  const handleToggleSave = async (influencerId) => {
    const id = String(influencerId || "");
    if (!id) return;
    const wasSaved = savedIds.has(id);
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (wasSaved) next.delete(id);
      else next.add(id);
      return next;
    });
    try {
      const res = await collaborationService.toggleSaved(id);
      window.dispatchEvent(new CustomEvent("ib:saved-updated"));
      toast.success(res?.saved ? "Creator saved" : "Removed from saved");
    } catch (err) {
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (wasSaved) next.add(id);
        else next.delete(id);
        return next;
      });
      toast.error(getApiErrorMessage(err, "Could not update bookmark"));
    }
  };

  const handleSend = (queryText) => {
    const clean = String(queryText || "").trim();
    if (!clean || isLoading) return;
    setInput("");
    sendMessage(clean);
  };

  useEffect(() => {
    if (isAuthenticated) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isLoading, isAuthenticated]);

  const handleChatScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setShowScrollBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 120);
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-20">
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
          <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
            <Bot className="h-8 w-8" />
          </div>
          <div className="space-y-2">
            <h1 className="font-heading text-2xl font-bold text-foreground">
              Sign in to use BridgeBot
            </h1>
            <p className="text-sm text-muted-foreground">
              Sign in or create a free account to chat with your role-powered
              BridgeBot assistant.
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
              to="/join"
              state={{ from: { pathname: "/bot" } }}
              className={buttonVariants({ variant: "primary", size: "lg" })}
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (
    isAuthenticated &&
    user?.role === ROLES.INFLUENCER &&
    isSubscriptionLocked
  ) {
    return (
      <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-amber-500/25 bg-[#111524] p-8 text-center shadow-2xl shadow-black/40">
          <div className="mx-auto flex size-16 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/15 text-amber-400">
            <Lock className="h-8 w-8" />
          </div>
          <div className="space-y-2">
            <h1 className="font-heading text-2xl font-bold text-white">
              BridgeBot Locked
            </h1>
            <p className="text-sm leading-relaxed text-slate-400">
              Your creator subscription is currently inactive or expired. Renew
              your monthly plan to unlock BridgeBot and restore your verified
              profile visibility.
            </p>
          </div>
          <Link
            to="/subscription/activate"
            className={buttonVariants({
              variant: "primary",
              size: "lg",
              className: "w-full",
            })}
          >
            Activate / Renew Subscription
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      {/* Header with Role-Based Mode Badge */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-card/50 px-4 py-3 backdrop-blur-sm sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
            <Bot className="h-4 w-4" />
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1 className="truncate font-heading text-sm font-semibold text-foreground sm:text-base">
              BridgeBot
            </h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${roleConfig.badgeCls}`}
            >
              <Sparkles className="h-3 w-3" />
              <span>{roleConfig.badge}</span>
            </span>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            clearChat();
            setInput("");
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          New Chat
        </Button>
      </div>

      {/* Scrollable Chat Area */}
      <div className="relative flex-1 min-h-0">
        <div
          ref={scrollRef}
          onScroll={handleChatScroll}
          className="h-full overflow-y-auto overscroll-contain scroll-smooth px-4 py-6 sm:px-6"
        >
          <div className="mx-auto max-w-4xl">
            {messages.length === 0 ? (
              <div className="flex min-h-[54vh] flex-col items-center justify-center space-y-6 py-8 text-center">
                <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
                  <Bot className="h-8 w-8" />
                </div>

                {/* Role-Specific Welcome Card & Clickable Starter Hint Chips */}
                <div className="w-full max-w-2xl space-y-5 rounded-3xl border border-slate-200 bg-white/80 p-6 backdrop-blur-xl sm:p-7 dark:border-white/10 dark:bg-white/[0.03]">
                  <div className="space-y-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${roleConfig.badgeCls}`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {roleConfig.badge}
                    </span>
                    <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {roleConfig.instruction}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {roleConfig.hints.map((hint) => (
                      <button
                        key={hint}
                        type="button"
                        onClick={() => handleSend(hint)}
                        className="rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-left text-xs font-medium text-slate-700 transition-colors hover:border-indigo-400/50 hover:bg-indigo-50/70 hover:text-indigo-700 dark:border-white/12 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:border-indigo-400/50 dark:hover:bg-indigo-500/15 dark:hover:text-white"
                      >
                        {hint}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-6 pb-6">
                {messages.map((msg) =>
                  msg.role === "user" ? (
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
                  ) : (
                    <div key={msg.id} className="flex flex-col items-start gap-1.5">
                      <div className="flex w-full items-start gap-3">
                        <div className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-xl border border-indigo-500/30 bg-gradient-to-br from-indigo-500/25 to-violet-500/20 text-indigo-500 shadow-[0_0_16px_rgba(99,102,241,0.22)] dark:text-indigo-300">
                          <Bot className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <BotMessageRenderer
                            text={msg.text}
                            sources={msg.sources}
                            creators={msg.creators}
                            savedIds={savedIds}
                            onToggleSave={
                              roleKey === "business" ? handleToggleSave : undefined
                            }
                          />
                        </div>
                      </div>
                      <span className="pl-11 text-[11px] text-muted-foreground tabular-nums">
                        {formatBubbleTime(msg.createdAt)}
                      </span>
                    </div>
                  )
                )}

                {isLoading && (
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
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={() =>
                endRef.current?.scrollIntoView({ behavior: "smooth" })
              }
              className="absolute bottom-4 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-indigo-400/35 bg-card/95 px-3.5 py-1.5 text-xs font-semibold text-foreground shadow-lg"
            >
              <ArrowDown className="h-3.5 w-3.5 text-indigo-400" />
              <span>Latest</span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Composer */}
      <div className="shrink-0 border-t border-border bg-card/80 px-4 py-3.5 backdrop-blur-xl sm:px-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend(input);
          }}
          className="mx-auto flex max-w-3xl items-center gap-2.5 rounded-2xl border border-border bg-inset p-1.5 shadow-sm focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/20"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isLoading}
            placeholder="Message BridgeBot..."
            className="h-11 border-0 bg-transparent px-3 shadow-none focus-visible:ring-0"
          />
          <Button
            type="submit"
            variant="ai"
            size="lg"
            disabled={isLoading || input.trim().length < 1}
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
