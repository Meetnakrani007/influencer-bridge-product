import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useMotionValue } from "framer-motion";
import {
  ArrowDown,
  ArrowUpRight,
  Plus,
  Send,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ROLES } from "@/constants/enums";
import { useBridgeBot } from "@/context/BridgeBotContext";
import BotMessageRenderer from "@/components/BotMessageRenderer";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const POS_STORAGE_KEY = "ib_bot_pos";

/** Original minimal inline SVG BridgeBot emblem (robot + bridge arch motif) */
function BridgeBotMark({ className = "h-7 w-7" }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id="bb_grad"
          x1="4"
          y1="4"
          x2="32"
          y2="32"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#A5B4FC" />
          <stop offset="1" stopColor="#C4B5FD" />
        </linearGradient>
      </defs>
      <circle cx="18" cy="6.5" r="2" fill="#34D399" />
      <path
        d="M18 8.5V12"
        stroke="url(#bb_grad)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect
        x="7"
        y="12"
        width="22"
        height="16"
        rx="6"
        stroke="url(#bb_grad)"
        strokeWidth="2.2"
        fill="rgba(99,102,241,0.18)"
      />
      <circle cx="14" cy="19" r="2" fill="#F8FAFC" />
      <circle cx="22" cy="19" r="2" fill="#F8FAFC" />
      <path
        d="M12.5 24.2C14.2 22.1 21.8 22.1 23.5 24.2"
        stroke="#A5B4FC"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function formatBubbleTime(timestamp) {
  const date = timestamp ? new Date(timestamp) : new Date();
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function TypingDots() {
  return (
    <div className="flex items-center gap-1 px-1 py-1">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="h-1.5 w-1.5 rounded-full bg-indigo-400"
          animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }}
          transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.16 }}
        />
      ))}
    </div>
  );
}

function clampOffset(pos, width, height) {
  const maxLeft = -Math.max(0, width - 88);
  const maxTop = -Math.max(0, height - 88);
  return {
    x: Math.min(0, Math.max(maxLeft, Number(pos?.x || 0))),
    y: Math.min(0, Math.max(maxTop, Number(pos?.y || 0))),
  };
}

function loadSavedPosition() {
  try {
    const raw = sessionStorage.getItem(POS_STORAGE_KEY);
    if (!raw) return { x: 0, y: 0 };
    const parsed = JSON.parse(raw);
    return clampOffset(parsed, window.innerWidth, window.innerHeight);
  } catch {
    return { x: 0, y: 0 };
  }
}

export default function FloatingAiBot() {
  const { user, isAuthenticated, isSubscriptionLocked } = useAuth();
  const { messages, isLoading, sendMessage, clearChat, roleConfig } =
    useBridgeBot();
  const location = useLocation();
  const navigate = useNavigate();
  const { pathname } = location;

  const [open, setOpen] = useState(false);
  const [orbHovered, setOrbHovered] = useState(false);
  const [input, setInput] = useState("");
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const endRef = useRef(null);
  const scrollRef = useRef(null);
  const popoverRef = useRef(null);
  const constraintsRef = useRef(null);

  const initialPos = loadSavedPosition();
  const x = useMotionValue(initialPos.x);
  const y = useMotionValue(initialPos.y);
  const hasDraggedRef = useRef(false);
  const dragResetTimerRef = useRef(null);

  const [openDownward, setOpenDownward] = useState(false);
  const [openRightward, setOpenRightward] = useState(false);

  const isExpiredInfluencer =
    isAuthenticated &&
    user?.role === ROLES.INFLUENCER &&
    isSubscriptionLocked;

  const isHidden =
    isExpiredInfluencer ||
    pathname.startsWith("/bot") ||
    pathname.startsWith("/ai-chat") ||
    pathname.startsWith("/messages") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/join") ||
    pathname.startsWith("/influencer/register");

  useEffect(() => {
    setOrbHovered(false);
  }, [pathname]);

  useEffect(() => {
    return () => {
      if (dragResetTimerRef.current) {
        clearTimeout(dragResetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleResize = () => {
      const clamped = clampOffset(
        { x: x.get(), y: y.get() },
        window.innerWidth,
        window.innerHeight
      );
      x.set(clamped.x);
      y.set(clamped.y);
      try {
        sessionStorage.setItem(POS_STORAGE_KEY, JSON.stringify(clamped));
      } catch {
        // Ignore storage error
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [x, y]);

  useEffect(() => {
    if (open && isAuthenticated) {
      const raf = requestAnimationFrame(() => {
        endRef.current?.scrollIntoView({ behavior: "smooth" });
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [messages, isLoading, open, isAuthenticated]);

  // Prevent scroll-chaining to the underlying page when cursor is inside the popover
  useEffect(() => {
    const popoverEl = popoverRef.current;
    if (!open || !popoverEl) return;

    const handleWheel = (e) => {
      e.stopPropagation();
      const scrollEl = scrollRef.current;
      if (!scrollEl || !scrollEl.contains(e.target)) {
        e.preventDefault();
        return;
      }

      const { scrollTop, scrollHeight, clientHeight } = scrollEl;
      const canScroll = scrollHeight > clientHeight;
      if (!canScroll) {
        e.preventDefault();
        return;
      }

      const atTop = scrollTop <= 0 && e.deltaY < 0;
      const atBottom =
        scrollTop + clientHeight >= scrollHeight - 1 && e.deltaY > 0;
      if (atTop || atBottom) {
        e.preventDefault();
      }
    };

    popoverEl.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      popoverEl.removeEventListener("wheel", handleWheel);
    };
  }, [open, isAuthenticated]);

  const handleMessageScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 120);
  };

  const scrollToBottom = () => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  if (isHidden) return null;

  const updatePopoverOrientation = () => {
    const currY = y.get();
    const currX = x.get();
    setOpenDownward(Math.abs(currY) > window.innerHeight * 0.55);
    setOpenRightward(Math.abs(currX) > window.innerWidth * 0.55);
  };

  const handleToggleOpen = (e) => {
    if (hasDraggedRef.current) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    setOrbHovered(false);
    updatePopoverOrientation();
    setOpen((prev) => !prev);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = input.trim();
    if (!clean || isLoading) return;
    setInput("");
    sendMessage(clean);
  };

  const handleExpandFullPage = () => {
    setOpen(false);
    navigate("/bot");
  };

  return (
    <>
      <div
        ref={constraintsRef}
        className="pointer-events-none fixed inset-4 z-40"
        aria-hidden="true"
      />

      <motion.div
        drag
        dragConstraints={constraintsRef}
        dragElastic={0.04}
        dragMomentum={false}
        style={{ x, y }}
        onDragStart={() => {
          if (dragResetTimerRef.current) {
            clearTimeout(dragResetTimerRef.current);
          }
          hasDraggedRef.current = true;
          setOrbHovered(false);
        }}
        onDragEnd={() => {
          const clamped = clampOffset(
            { x: x.get(), y: y.get() },
            window.innerWidth,
            window.innerHeight
          );
          x.set(clamped.x);
          y.set(clamped.y);
          try {
            sessionStorage.setItem(POS_STORAGE_KEY, JSON.stringify(clamped));
          } catch {
            // Ignore storage error
          }
          updatePopoverOrientation();
          dragResetTimerRef.current = setTimeout(() => {
            hasDraggedRef.current = false;
          }, 150);
        }}
        className="fixed bottom-6 right-6 z-50"
      >
        <AnimatePresence>
          {open && (
            <motion.div
              ref={popoverRef}
              initial={{ opacity: 0, y: openDownward ? -10 : 12, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: openDownward ? -8 : 10, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              onPointerDownCapture={(e) => e.stopPropagation()}
              className={`absolute flex w-[430px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden overscroll-contain rounded-2xl border border-border bg-card shadow-2xl shadow-black/50 ${
                isAuthenticated
                  ? "h-[min(580px,calc(100vh-7rem))] max-h-[calc(100vh-6rem)]"
                  : "h-auto max-h-[calc(100vh-6rem)]"
              } ${openDownward ? "top-17" : "bottom-17"} ${
                openRightward ? "left-0" : "right-0"
              }`}
            >
              {/* Pinned Unified Header with Exact Role Mode Badge */}
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-gradient-to-r from-indigo-500/12 via-violet-500/10 to-transparent px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-indigo-500/20">
                    <BridgeBotMark className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate font-heading text-sm font-semibold text-foreground">
                        BridgeBot
                      </h3>
                    </div>
                    {isAuthenticated && (
                      <span
                        className={`mt-0.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${roleConfig.badgeCls}`}
                      >
                        <Sparkles className="h-2.5 w-2.5 shrink-0" />
                        <span className="truncate">{roleConfig.badge}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {isAuthenticated && (
                    <>
                      <button
                        type="button"
                        onClick={clearChat}
                        aria-label="Start new BridgeBot chat"
                        title="New Chat"
                        className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleExpandFullPage}
                        aria-label="Open full BridgeBot chat"
                        className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <span className="hidden sm:inline">Expand</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close BridgeBot"
                    className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {!isAuthenticated ? (
                <div className="space-y-5 p-6 text-center">
                  <div className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-white/20 bg-indigo-500/20 shadow-[0_8px_32px_rgba(99,102,241,0.28)]">
                    <BridgeBotMark className="h-9 w-9" />
                  </div>
                  <div className="space-y-1.5">
                    <h4 className="font-heading text-lg font-bold text-foreground">
                      Sign in to use BridgeBot
                    </h4>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Sign in or create a free account to chat with your
                      role-powered BridgeBot assistant.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <Link
                      to="/login"
                      state={{ from: location }}
                      onClick={() => setOpen(false)}
                      className={buttonVariants({
                        variant: "outline",
                        size: "default",
                      })}
                    >
                      Sign In
                    </Link>
                    <Link
                      to="/join"
                      state={{ from: location }}
                      onClick={() => setOpen(false)}
                      className={buttonVariants({
                        variant: "primary",
                        size: "default",
                      })}
                    >
                      Create Account
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  {/* Scrollable Unified Message Stream */}
                  <div className="relative flex-1 min-h-0">
                    <div
                      ref={scrollRef}
                      onScroll={handleMessageScroll}
                      className="h-full overflow-y-auto overscroll-contain scroll-smooth px-3.5 py-3 space-y-3"
                    >
                      {messages.length === 0 ? (
                        <div className="flex h-full flex-col justify-center space-y-4 py-4">
                          <div className="space-y-2 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 text-center dark:border-white/10 dark:bg-white/[0.03]">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${roleConfig.badgeCls}`}
                            >
                              <Sparkles className="h-3 w-3" />
                              {roleConfig.badge}
                            </span>
                            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                              {roleConfig.instruction}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 gap-2">
                            {roleConfig.hints.map((hint) => (
                              <button
                                key={hint}
                                type="button"
                                onClick={() => sendMessage(hint)}
                                className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-indigo-400/50 hover:bg-indigo-50/70 hover:text-indigo-700 dark:border-white/12 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:border-indigo-400/50 dark:hover:bg-indigo-500/15 dark:hover:text-white"
                              >
                                {hint}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        messages.map((msg) => {
                          if (msg.role === "user") {
                            return (
                              <div
                                key={msg.id}
                                className="flex flex-col items-end gap-1"
                              >
                                <div className="flex w-full items-end justify-end gap-2">
                                  <div className="w-fit max-w-[82%] rounded-2xl rounded-br-sm bg-gradient-to-br from-indigo-500 to-indigo-600 px-3.5 py-2 text-xs leading-relaxed text-white shadow-sm">
                                    {msg.text}
                                  </div>
                                  <div className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border bg-inset text-muted-foreground">
                                    <User className="h-3.5 w-3.5" />
                                  </div>
                                </div>
                                <span className="pr-8 text-[10px] text-muted-foreground tabular-nums">
                                  {formatBubbleTime(msg.createdAt)}
                                </span>
                              </div>
                            );
                          }

                          return (
                            <div
                              key={msg.id}
                              className="flex flex-col items-start gap-1"
                            >
                              <div className="flex w-full items-start gap-2">
                                <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg border border-indigo-500/25 bg-indigo-500/15">
                                  <BridgeBotMark className="h-4 w-4" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <BotMessageRenderer
                                    text={msg.text}
                                    sources={msg.sources}
                                    creators={msg.creators}
                                    onCreatorClick={() => setOpen(false)}
                                    widget
                                  />
                                </div>
                              </div>
                              <span className="pl-8 text-[10px] text-muted-foreground tabular-nums">
                                {formatBubbleTime(msg.createdAt)}
                              </span>
                            </div>
                          );
                        })
                      )}

                      {isLoading && (
                        <div className="flex items-end gap-2">
                          <div className="flex size-6 shrink-0 items-center justify-center rounded-lg border border-indigo-500/25 bg-indigo-500/15">
                            <BridgeBotMark className="h-4 w-4" />
                          </div>
                          <div className="w-fit rounded-2xl rounded-bl-sm border border-border bg-inset px-3 py-2">
                            <TypingDots />
                          </div>
                        </div>
                      )}

                      <div ref={endRef} />
                    </div>

                    <AnimatePresence>
                      {showScrollBottom && (
                        <motion.button
                          type="button"
                          initial={{ opacity: 0, y: 6, scale: 0.9 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 6, scale: 0.9 }}
                          transition={{ duration: 0.16 }}
                          onClick={scrollToBottom}
                          aria-label="Scroll to latest messages"
                          className="absolute bottom-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-indigo-400/35 bg-card/95 text-foreground shadow-lg shadow-black/30 backdrop-blur-md transition-colors hover:border-indigo-400/60 hover:bg-indigo-500/20"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </motion.button>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Pinned Footer Composer */}
                  <form
                    onSubmit={handleSubmit}
                    className="flex shrink-0 items-center gap-2 border-t border-border bg-card p-3"
                  >
                    <Input
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      disabled={isLoading}
                      placeholder="Message BridgeBot..."
                      className="h-10 rounded-xl text-xs"
                    />
                    <Button
                      type="submit"
                      variant="ai"
                      size="icon-lg"
                      disabled={isLoading || input.trim().length < 1}
                      aria-label="Send message to BridgeBot"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </form>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Glassy Draggable BridgeBot Emblem Orb */}
        <div className="relative">
          <AnimatePresence>
            {orbHovered && !open && (
              <motion.span
                initial={{ opacity: 0, x: 6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 6 }}
                transition={{ duration: 0.14 }}
                className="pointer-events-none absolute right-16 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground shadow-lg"
              >
                Ask BridgeBot
              </motion.span>
            )}
          </AnimatePresence>

          <button
            type="button"
            onClick={handleToggleOpen}
            onMouseEnter={() => setOrbHovered(true)}
            onMouseLeave={() => setOrbHovered(false)}
            onBlur={() => setOrbHovered(false)}
            aria-label={open ? "Close BridgeBot" : "Ask BridgeBot"}
            className="relative flex h-14 w-14 cursor-grab items-center justify-center rounded-2xl border border-white/20 bg-indigo-500/20 shadow-[0_8px_32px_rgba(99,102,241,0.28)] backdrop-blur-xl transition-colors hover:border-indigo-400/50 hover:bg-indigo-500/30 active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            {open ? (
              <X className="h-5 w-5 text-foreground" />
            ) : (
              <BridgeBotMark className="h-8 w-8" />
            )}

            {!open && (
              <span className="absolute -right-0.5 -top-0.5 flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-background" />
              </span>
            )}
          </button>
        </div>
      </motion.div>
    </>
  );
}
