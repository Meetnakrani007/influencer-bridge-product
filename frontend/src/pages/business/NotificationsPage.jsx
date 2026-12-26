import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Bell, CheckCheck } from "lucide-react";
import { notificationService } from "@/services/notification.service";
import { useSocket } from "@/context/SocketContext";
import { formatRelativeTime, getApiErrorMessage } from "@/utils/formatters";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { FadeUp } from "@/components/common/MotionPrimitives";

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { setUnreadNotificationCount, refreshUnreadCounts } = useSocket();

  const [tab, setTab] = useState("ALL");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const data = await notificationService.list({
        page: 1,
        limit: 50,
        ...(tab === "UNREAD" ? { unreadOnly: "true" } : {}),
      });
      setItems(data?.items || []);
      if (typeof data?.unreadCount === "number") {
        setUnreadNotificationCount(data.unreadCount);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load notifications"));
    } finally {
      setLoading(false);
    }
  }, [tab, setUnreadNotificationCount]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadNotificationCount(0);
      toast.success("All notifications marked as read");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not mark all read"));
    }
  };

  const handleOpenNotification = async (notif) => {
    if (!notif.isRead) {
      try {
        await notificationService.markRead(notif._id);
        setItems((prev) =>
          prev.map((n) => (n._id === notif._id ? { ...n, isRead: true } : n))
        );
        refreshUnreadCounts();
      } catch {
        // Non-blocking
      }
    }

    if (notif.entityType === "Conversation" && notif.entityId) {
      navigate(`/messages/${notif.entityId}`);
    } else if (notif.entityType === "CollaborationRequest") {
      navigate("/collaborations");
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <FadeUp className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Notifications
          </h1>
          <p className="text-sm text-muted-foreground">
            Live updates on requests, messages, and safety alerts.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={handleMarkAllRead}>
          <CheckCheck className="h-4 w-4" />
          Mark all as read
        </Button>
      </FadeUp>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto rounded-xl border border-border bg-card p-1">
          <TabsTrigger value="ALL" className="rounded-lg px-4 py-1.5 text-xs">
            All
          </TabsTrigger>
          <TabsTrigger value="UNREAD" className="rounded-lg px-4 py-1.5 text-xs">
            Unread
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-2xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center space-y-2">
          <Bell className="mx-auto h-9 w-9 text-muted-foreground/50" />
          <p className="text-sm font-medium text-foreground">
            {tab === "UNREAD"
              ? "You're all caught up!"
              : "No notifications yet"}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((notif) => (
            <button
              key={notif._id}
              type="button"
              onClick={() => handleOpenNotification(notif)}
              className={`w-full rounded-2xl border p-4 text-left transition-all hover:border-primary/40 ${
                notif.isRead
                  ? "border-border bg-card"
                  : "border-primary/35 bg-primary/8"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!notif.isRead && (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />
                    )}
                    <h3 className="font-heading text-sm font-semibold text-foreground">
                      {notif.title}
                    </h3>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {notif.body}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {formatRelativeTime(notif.createdAt)}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
