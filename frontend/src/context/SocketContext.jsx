import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { io } from "socket.io-client";
import toast from "react-hot-toast";
import { SOCKET_URL, tokenStorage } from "@/services/api";
import { notificationService } from "@/services/notification.service";
import { chatService } from "@/services/chat.service";
import { useAuth } from "./AuthContext";

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { isAuthenticated, user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [unreadMessageCount, setUnreadMessageCount] = useState(0);

  const refreshUnreadCounts = useCallback(async () => {
    if (!isAuthenticated) {
      setUnreadNotificationCount(0);
      setUnreadMessageCount(0);
      return;
    }

    try {
      const [notifData, convData] = await Promise.all([
        notificationService.list({ page: 1, limit: 1 }),
        chatService.listConversations({ page: 1, limit: 50 }),
      ]);
      setUnreadNotificationCount(Number(notifData?.unreadCount || 0));
      const totalMsgUnread = (convData?.items || []).reduce(
        (sum, conv) => sum + Number(conv.unreadCount || 0),
        0
      );
      setUnreadMessageCount(totalMsgUnread);
    } catch {
      // Non-fatal background sync
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !user?._id) {
      setUnreadNotificationCount(0);
      setUnreadMessageCount(0);
      return;
    }

    refreshUnreadCounts();

    const token = tokenStorage.getAccessToken();
    if (!token) return;

    const socketClient = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
    });

    setSocket(socketClient);

    socketClient.on("notification:new", (payload) => {
      const notif = payload?.notification;
      setUnreadNotificationCount((prev) => prev + 1);
      if (notif?.title) {
        toast(notif.title, {
          icon: "🔔",
          duration: 3500,
        });
      }
    });

    socketClient.on("message:new", (payload) => {
      const msg = payload?.message;
      if (msg && String(msg.senderId) !== String(user._id)) {
        setUnreadMessageCount((prev) => prev + 1);
      }
    });

    socketClient.on("message:purged", () => {
      refreshUnreadCounts();
    });

    socketClient.on("request:status_updated", () => {
      refreshUnreadCounts();
    });

    return () => {
      socketClient.disconnect();
      setSocket(null);
    };
  }, [isAuthenticated, user?._id, refreshUnreadCounts]);

  const value = useMemo(
    () => ({
      socket,
      unreadNotificationCount,
      setUnreadNotificationCount,
      unreadMessageCount,
      setUnreadMessageCount,
      refreshUnreadCounts,
    }),
    [
      socket,
      unreadNotificationCount,
      unreadMessageCount,
      refreshUnreadCounts,
    ]
  );

  return (
    <SocketContext.Provider value={value}>{children}</SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error("useSocket must be used inside SocketProvider");
  }
  return ctx;
}
