import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import toast from "react-hot-toast";
import { ArrowRight, Bell, CheckCheck, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/context/SocketContext";
import { ROLES } from "@/constants/enums";
import { notificationService } from "@/services/notification.service";
import { formatRelativeTime, getApiErrorMessage } from "@/utils/formatters";
import { cn } from "@/lib/utils";

export default function NotificationPopover() {
  const { user } = useAuth();
  const {
    socket,
    unreadNotificationCount,
    setUnreadNotificationCount,
    refreshUnreadCounts,
  } = useSocket();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef(null);

  const clearOnOpenRef = useRef(false);

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    const shouldClear = clearOnOpenRef.current;
    clearOnOpenRef.current = false;
    try {
      const data = await notificationService.list({ page: 1, limit: 20 });
      setItems(data?.items || []);
      if (shouldClear) {
        setUnreadNotificationCount(0);
        try {
          await notificationService.markAllRead();
        } catch {
          if (typeof data?.unreadCount === "number") {
            setUnreadNotificationCount(data.unreadCount);
          }
        }
      } else if (typeof data?.unreadCount === "number") {
        setUnreadNotificationCount(data.unreadCount);
      }
    } catch {
      // Fail softly inside popover
    } finally {
      setLoading(false);
    }
  }, [setUnreadNotificationCount]);

  useEffect(() => {
    if (open) {
      fetchNotifications();
    }
  }, [open, fetchNotifications]);

  // Live socket sync when popover is open
  useEffect(() => {
    if (!socket) return;
    const handleNew = (payload) => {
      const notif = payload?.notification;
      if (notif?._id) {
        setItems((prev) => [
          notif,
          ...prev.filter((item) => item._id !== notif._id),
        ]);
      }
    };
    socket.on("notification:new", handleNew);
    return () => {
      socket.off("notification:new", handleNew);
    };
  }, [socket]);

  // Outside click & Escape close
  useEffect(() => {
    if (!open) return;

    const handleMouseDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleMarkAllRead = async () => {
    if (markingAll || unreadNotificationCount === 0) return;
    setMarkingAll(true);
    try {
      await notificationService.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadNotificationCount(0);
      toast.success("All notifications marked as read");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not mark all as read"));
    } finally {
      setMarkingAll(false);
    }
  };

  const handleOpenItem = async (notif) => {
    if (!notif.isRead) {
      setItems((prev) =>
        prev.map((n) => (n._id === notif._id ? { ...n, isRead: true } : n))
      );
      setUnreadNotificationCount((prev) => Math.max(0, prev - 1));
      try {
        await notificationService.markRead(notif._id);
        refreshUnreadCounts();
      } catch {
        // Non-blocking
      }
    }

    setOpen(false);

    if (notif.entityType === "Conversation" && notif.entityId) {
      navigate(`/messages/${notif.entityId}`);
    } else if (notif.entityType === "CollaborationRequest") {
      if (user?.role === ROLES.INFLUENCER) {
        navigate("/influencer/requests");
      } else {
        navigate("/collaborations");
      }
    } else {
      navigate("/notifications");
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const nextOpen = !open;
          if (nextOpen && unreadNotificationCount > 0) {
            clearOnOpenRef.current = true;
            setUnreadNotificationCount(0);
          }
          setOpen(nextOpen);
        }}
        aria-label="Notifications"
        aria-expanded={open}
        aria-haspopup="true"
        className={cn(
          "relative inline-flex size-9 items-center justify-center rounded-xl border transition-colors",
          open
            ? "border-primary/40 bg-primary/12 text-primary"
            : "border-slate-200/80 bg-white/70 text-muted-foreground hover:bg-muted hover:text-foreground dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/[0.08]"
        )}
      >
        <Bell className="h-4 w-4" />
        {unreadNotificationCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white tabular-nums">
            {unreadNotificationCount > 99 ? "99+" : unreadNotificationCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            role="dialog"
            aria-label="Notifications popover"
            className="absolute right-0 top-12 z-50 w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 shadow-xl shadow-slate-900/10 backdrop-blur-xl dark:border-white/10 dark:bg-[#111528]/92 dark:shadow-2xl dark:shadow-black/50"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <h3 className="font-heading text-sm font-semibold text-foreground">
                  Notifications
                </h3>
                {unreadNotificationCount > 0 && (
                  <span className="inline-flex h-5 items-center rounded-full bg-primary/15 px-2 text-[10px] font-bold text-primary tabular-nums dark:text-indigo-300">
                    {unreadNotificationCount} unread
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={markingAll || unreadNotificationCount === 0}
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
              >
                {markingAll ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <CheckCheck className="h-3 w-3" />
                )}
                Mark all read
              </button>
            </div>

            {/* Scrollable List */}
            <div className="max-h-[380px] overflow-y-auto divide-y divide-border/60">
              {loading ? (
                <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
                  Loading notifications...
                </div>
              ) : items.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-2">
                  <Bell className="mx-auto h-7 w-7 text-muted-foreground/40" />
                  <p className="text-xs font-medium text-foreground">
                    You&apos;re all caught up
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    New requests, replies, and updates will appear here.
                  </p>
                </div>
              ) : (
                items.map((notif) => (
                  <button
                    key={notif._id}
                    type="button"
                    onClick={() => handleOpenItem(notif)}
                    className={cn(
                      "w-full px-4 py-3 text-left transition-colors hover:bg-muted/60",
                      !notif.isRead && "bg-primary/6"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          {!notif.isRead && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />
                          )}
                          <p className="truncate text-xs font-semibold text-foreground">
                            {notif.title}
                          </p>
                        </div>
                        <p className="line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                          {notif.body}
                        </p>
                      </div>
                      <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
                        {formatRelativeTime(notif.createdAt)}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-border bg-inset/60 px-4 py-2.5">
              <Link
                to="/notifications"
                onClick={() => setOpen(false)}
                className="flex items-center justify-center gap-1.5 text-xs font-semibold text-primary transition-colors hover:underline dark:text-indigo-300"
              >
                <span>View all notifications</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
