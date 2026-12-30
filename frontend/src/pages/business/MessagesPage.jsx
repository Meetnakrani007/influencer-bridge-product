import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Flag,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  MoreVertical,
  Paperclip,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/context/SocketContext";
import { SOCKET_URL } from "@/services/api";
import { chatService } from "@/services/chat.service";
import { collaborationService } from "@/services/collaboration.service";
import { COLLAB_STATUS_META } from "@/constants/enums";
import {
  formatINR,
  formatRelativeTime,
  getApiErrorMessage,
  getInitials,
} from "@/utils/formatters";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const ALLOWED_FILE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES_PER_MESSAGE = 3;

function formatBytes(bytes) {
  const num = Number(bytes || 0);
  if (num >= 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(1)} MB`;
  if (num >= 1024) return `${Math.round(num / 1024)} KB`;
  return `${num} B`;
}

function resolveAttachmentUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${SOCKET_URL}${url.startsWith("/") ? url : `/${url}`}`;
}

export default function MessagesPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { socket, refreshUnreadCounts } = useSocket();

  const [conversations, setConversations] = useState([]);
  const [loadingConvs, setLoadingConvs] = useState(true);

  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [draft, setDraft] = useState("");
  const [pendingFiles, setPendingFiles] = useState([]);
  const [sending, setSending] = useState(false);
  const [composerError, setComposerError] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);

  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolving, setResolving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingConv, setDeletingConv] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());

  const [reportTarget, setReportTarget] = useState(null);
  const [reportReason, setReportReason] = useState("");
  const [reporting, setReporting] = useState(false);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  const loadConversations = useCallback(async () => {
    setLoadingConvs(true);
    try {
      const data = await chatService.listConversations({ page: 1, limit: 50 });
      const list = data?.items || [];
      setConversations(list);
      if (!conversationId && list.length > 0 && window.innerWidth >= 768) {
        navigate(`/messages/${list[0]._id}`, { replace: true });
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load conversations"));
    } finally {
      setLoadingConvs(false);
    }
  }, [conversationId, navigate]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (!conversationId) {
      setActiveConv(null);
      setMessages([]);
      return;
    }

    let active = true;
    setLoadingMessages(true);
    setComposerError(null);
    setPendingFiles([]);

    chatService
      .getMessages(conversationId, { page: 1, limit: 100 })
      .then((data) => {
        if (!active) return;
        setActiveConv(data?.conversation || null);
        setMessages(data?.messages || data?.items || []);
        return chatService.markRead(conversationId).catch(() => {});
      })
      .then(() => {
        if (!active) return;
        setConversations((prev) =>
          prev.map((c) =>
            c._id === conversationId ? { ...c, unreadCount: 0 } : c
          )
        );
        refreshUnreadCounts();
      })
      .catch((err) => {
        if (!active) return;
        toast.error(getApiErrorMessage(err, "Failed to load messages"));
      })
      .finally(() => {
        if (active) setLoadingMessages(false);
      });

    return () => {
      active = false;
    };
  }, [conversationId, refreshUnreadCounts]);

  useEffect(() => {
    if (!socket || !conversationId) return;

    socket.emit("conversation:join", conversationId);

    const handleNewMessage = (payload) => {
      const msg = payload?.message;
      if (!msg || String(msg.conversationId) !== String(conversationId)) {
        return;
      }
      setMessages((prev) => {
        if (prev.some((m) => m._id === msg._id)) return prev;
        return [...prev, msg];
      });
      if (payload?.conversation) {
        setActiveConv((prev) => ({
          ...prev,
          ...payload.conversation,
        }));
      }
      chatService.markRead(conversationId).catch(() => {});
    };

    const handlePurgedMessage = (payload) => {
      if (String(payload?.conversationId) !== String(conversationId)) return;
      setMessages((prev) =>
        prev.filter((m) => String(m._id) !== String(payload?.messageId))
      );
      toast("A message was removed by moderation.", { icon: "🛡️" });
    };

    const handleStatusUpdated = (payload) => {
      if (String(payload?.conversationId) !== String(conversationId)) return;
      setActiveConv((prev) =>
        prev
          ? {
              ...prev,
              isChatUnlocked: payload?.isChatUnlocked ?? prev.isChatUnlocked,
              isClosed: payload?.isClosed ?? prev.isClosed,
              collaborationRequestId: prev.collaborationRequestId
                ? {
                    ...prev.collaborationRequestId,
                    status: payload?.status || prev.collaborationRequestId.status,
                  }
                : prev.collaborationRequestId,
            }
          : prev
      );
      setConversations((prev) =>
        prev.map((c) =>
          c._id === conversationId
            ? {
                ...c,
                isClosed: payload?.isClosed ?? c.isClosed,
                collaborationRequestId: c.collaborationRequestId
                  ? {
                      ...c.collaborationRequestId,
                      status: payload?.status || c.collaborationRequestId.status,
                    }
                  : c.collaborationRequestId,
              }
            : c
        )
      );
    };

    socket.on("message:new", handleNewMessage);
    socket.on("message:purged", handlePurgedMessage);
    socket.on("request:status_updated", handleStatusUpdated);

    return () => {
      socket.emit("conversation:leave", conversationId);
      socket.off("message:new", handleNewMessage);
      socket.off("message:purged", handlePurgedMessage);
      socket.off("request:status_updated", handleStatusUpdated);
    };
  }, [socket, conversationId]);

  // Global listener for chat deletion (works whether thread is open or just listed in Inbox)
  useEffect(() => {
    if (!socket) return;
    const handleConversationDeleted = (payload) => {
      const deletedId = String(payload?.conversationId || "");
      if (!deletedId) return;

      setConversations((prev) =>
        prev.filter((c) => String(c._id) !== deletedId)
      );

      if (String(conversationId || "") === deletedId) {
        setActiveConv(null);
        setMessages([]);
        navigate("/messages", { replace: true });
        if (payload?.deletedForBoth && payload?.deletedByRole === "INFLUENCER") {
          toast("Creator closed and deleted this chat.", { icon: "ℹ️" });
        } else if (payload?.deletedForBoth) {
          toast("This chat was deleted.", { icon: "ℹ️" });
        }
      }
      refreshUnreadCounts();
    };

    const handleGlobalStatusUpdated = (payload) => {
      const targetConvId = String(payload?.conversationId || "");
      if (!targetConvId) return;
      setConversations((prev) =>
        prev.map((c) =>
          String(c._id) === targetConvId
            ? {
                ...c,
                isClosed: payload?.isClosed ?? c.isClosed,
                collaborationRequestId: c.collaborationRequestId
                  ? {
                      ...c.collaborationRequestId,
                      status:
                        payload?.status || c.collaborationRequestId.status,
                    }
                  : c.collaborationRequestId,
              }
            : c
        )
      );
      if (String(conversationId || "") === targetConvId) {
        setActiveConv((prev) =>
          prev
            ? {
                ...prev,
                isClosed: payload?.isClosed ?? prev.isClosed,
                collaborationRequestId: prev.collaborationRequestId
                  ? {
                      ...prev.collaborationRequestId,
                      status:
                        payload?.status || prev.collaborationRequestId.status,
                    }
                  : prev.collaborationRequestId,
              }
            : prev
        );
      }
    };

    socket.on("conversation:deleted", handleConversationDeleted);
    socket.on("request:status_updated", handleGlobalStatusUpdated);
    return () => {
      socket.off("conversation:deleted", handleConversationDeleted);
      socket.off("request:status_updated", handleGlobalStatusUpdated);
    };
  }, [socket, conversationId, navigate, refreshUnreadCounts]);

  // Live 1-second tick for active chat timeout countdown (auto-unlocks composer at 00:00)
  const timeoutEndMs = user?.chatTimeoutUntil
    ? new Date(user.chatTimeoutUntil).getTime()
    : 0;
  const isTimedOut = timeoutEndMs > nowMs;

  useEffect(() => {
    if (!timeoutEndMs || timeoutEndMs <= Date.now()) return;
    setNowMs(Date.now());
    const interval = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= timeoutEndMs) {
        clearInterval(interval);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [timeoutEndMs]);

  const formatCountdown = (endMs) => {
    const diffSec = Math.max(0, Math.ceil((endMs - nowMs) / 1000));
    const h = Math.floor(diffSec / 3600);
    const m = Math.floor((diffSec % 3600) / 60);
    const s = diffSec % 60;
    const pad = (n) => String(n).padStart(2, "0");
    if (h > 0) return `${h}h ${pad(m)}m ${pad(s)}s`;
    return `${pad(m)}m ${pad(s)}s`;
  };

  // Smooth auto-scroll on thread open and every new message/attachment
  useEffect(() => {
    if (!loadingMessages && messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, loadingMessages, conversationId]);

  const handleSelectFiles = (e) => {
    const chosen = Array.from(e.target.files || []);
    e.target.value = "";
    if (chosen.length === 0) return;

    const valid = [];
    for (const file of chosen) {
      if (!ALLOWED_FILE_TYPES.has(file.type)) {
        toast.error(`${file.name}: Only JPG, PNG, WebP, or PDF files are allowed.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`${file.name}: File exceeds 5 MB limit.`);
        continue;
      }
      valid.push(file);
    }

    setPendingFiles((prev) => {
      const merged = [...prev, ...valid].slice(0, MAX_FILES_PER_MESSAGE);
      if (prev.length + valid.length > MAX_FILES_PER_MESSAGE) {
        toast("Up to 3 attachments per message.", { icon: "📎" });
      }
      return merged;
    });
  };

  const removePendingFile = (idx) => {
    setPendingFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!conversationId || (!draft.trim() && pendingFiles.length === 0) || sending) {
      return;
    }

    setSending(true);
    setComposerError(null);
    try {
      const res =
        pendingFiles.length > 0
          ? await chatService.sendWithAttachments(
              conversationId,
              draft.trim(),
              pendingFiles
            )
          : await chatService.sendMessage(conversationId, draft.trim());

      setDraft("");
      setPendingFiles([]);

      if (res?.message) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === res.message._id)) return prev;
          return [...prev, res.message];
        });
      }
      if (res?.conversation) {
        setActiveConv((prev) => ({ ...prev, ...res.conversation }));
        setConversations((prev) =>
          prev.map((c) =>
            c._id === conversationId
              ? {
                  ...c,
                  lastMessagePreview: res.conversation.lastMessagePreview,
                  lastMessageAt: res.conversation.lastMessageAt,
                }
              : c
          )
        );
      }
    } catch (err) {
      const status = err?.response?.status;
      const code = err?.response?.data?.code;
      const strikeInfo = err?.response?.data?.strikeInfo;
      const msg = getApiErrorMessage(err, "Message could not be sent");
      setComposerError({ status, code, message: msg });
      if (strikeInfo) {
        window.dispatchEvent(
          new CustomEvent("ib:moderation-strike", { detail: strikeInfo })
        );
      } else if (!(status === 429 && code === "RATE_LIMITED")) {
        toast.error(msg);
      }
    } finally {
      setSending(false);
    }
  };

  const handleResolveChat = async () => {
    const reqId = activeConv?.collaborationRequestId?._id;
    if (!reqId) return;
    setResolving(true);
    try {
      await collaborationService.updateStatus(reqId, { status: "COMPLETED" });
      setActiveConv((prev) => ({
        ...prev,
        isClosed: true,
        collaborationRequestId: {
          ...prev.collaborationRequestId,
          status: "COMPLETED",
        },
      }));
      setConversations((prev) =>
        prev.map((c) =>
          c._id === conversationId
            ? {
                ...c,
                isClosed: true,
                collaborationRequestId: {
                  ...c.collaborationRequestId,
                  status: "COMPLETED",
                },
              }
            : c
        )
      );
      setResolveOpen(false);
      toast.success("Collaboration marked resolved and chat closed.");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not close conversation."));
    } finally {
      setResolving(false);
    }
  };

  const handleConfirmDeleteConversation = async () => {
    if (!deleteTarget?._id) return;
    setDeletingConv(true);
    try {
      const res = await chatService.deleteConversation(deleteTarget._id);
      const removedId = deleteTarget._id;
      setConversations((prev) => prev.filter((c) => c._id !== removedId));
      setDeleteTarget(null);
      if (conversationId === removedId) {
        setActiveConv(null);
        setMessages([]);
        navigate("/messages", { replace: true });
      }
      refreshUnreadCounts();
      if (res?.deletedForBoth && isInfluencerUser) {
        toast.success("Chat deleted for both sides and collaboration closed.");
      } else if (res?.status === "DECLINED") {
        toast.success("Chat removed and collaboration closed.");
      } else {
        toast.success("Chat removed from your inbox.");
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not delete chat."));
    } finally {
      setDeletingConv(false);
    }
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (!reportTarget?._id || reportReason.trim().length < 3) {
      toast.error("Please describe why you are reporting this message.");
      return;
    }
    setReporting(true);
    try {
      await chatService.reportMessage(reportTarget._id, reportReason.trim());
      toast.success("Message reported for moderation review");
      setReportTarget(null);
      setReportReason("");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to report message"));
    } finally {
      setReporting(false);
    }
  };

  const isBusinessUser = user?.role === "BUSINESS";
  const isInfluencerUser = user?.role === "INFLUENCER";
  const isLockedForBusiness =
    isBusinessUser && activeConv && !activeConv.isChatUnlocked;
  const isBanned = Boolean(user?.isBanned);
  const strikeCount = Math.max(user?.strikeCount || 0, user?.moderationStrikes || 0);
  const isComposerDisabled = isBanned || isTimedOut || isLockedForBusiness || sending;
  const campaign = activeConv?.collaborationRequestId;
  const statusMeta = COLLAB_STATUS_META[campaign?.status] || {};
  const isThreadClosed =
    Boolean(activeConv?.isClosed) ||
    ["COMPLETED", "REJECTED", "DECLINED", "ARCHIVED"].includes(campaign?.status);
  const canInfluencerResolve =
    isInfluencerUser &&
    !isThreadClosed &&
    ["IN_DISCUSSION", "ACCEPTED"].includes(campaign?.status);

  return (
    <div className="h-full w-full p-2.5 sm:p-4 overflow-hidden">
      <div className="flex h-full w-full min-h-0 overflow-hidden rounded-2xl border border-border bg-card shadow-lg shadow-black/10">
        {/* Left Inbox Pane (Strictly bounded flex column) */}
        <div
          className={`flex h-full w-full min-h-0 shrink-0 flex-col border-r border-border md:w-80 ${
            conversationId ? "hidden md:flex" : "flex"
          }`}
        >
          <div className="shrink-0 border-b border-border px-4 py-3.5">
            <h1 className="font-heading text-base font-semibold text-foreground">
              Inbox
            </h1>
            <p className="text-xs text-muted-foreground">
              Business-only moderated campaign threads
            </p>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto">
            {loadingConvs ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-xl" />
                ))}
              </div>
            ) : conversations.length === 0 ? (
              <div className="p-8 text-center">
                <MessageSquare className="mx-auto h-8 w-8 text-muted-foreground/50" />
                <p className="mt-2 text-xs text-muted-foreground">
                  {isBusinessUser
                    ? "No conversations yet. Send a promotion request to start chatting."
                    : "No conversations yet. Accept an incoming campaign request to start chatting with brands."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/70">
                {conversations.map((conv) => {
                  const otherName = isBusinessUser
                    ? conv?.influencerProfileId?.displayName
                    : conv?.userId?.name;
                  const isActive = conv._id === conversationId;
                  const isRemovedPreview =
                    conv.lastMessagePreview ===
                    "[Message removed by moderation]";

                  return (
                    <button
                      key={conv._id}
                      type="button"
                      onClick={() => navigate(`/messages/${conv._id}`)}
                      className={`w-full px-4 py-3.5 text-left transition-colors hover:bg-muted/50 ${
                        isActive ? "bg-primary/10" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-3">
                          <Avatar className="h-9 w-9 shrink-0 border border-border">
                            <AvatarImage
                              src={
                                conv?.influencerProfileId?.avatarUrl ||
                                undefined
                              }
                            />
                            <AvatarFallback className="bg-inset font-heading text-xs font-bold text-primary">
                              {getInitials(otherName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-semibold text-foreground">
                                {otherName || "Conversation"}
                              </span>
                              {!conv.isChatUnlocked && !conv.isClosed && (
                                <Lock className="h-3 w-3 shrink-0 text-muted-foreground" />
                              )}
                              {conv.isClosed && (
                                <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-500" />
                              )}
                            </div>
                            <p className="truncate text-[11px] font-medium text-primary">
                              {conv?.collaborationRequestId?.title}
                            </p>
                            <p
                              className={`mt-0.5 truncate text-xs ${
                                isRemovedPreview
                                  ? "italic text-muted-foreground"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {conv.lastMessagePreview ||
                                (conv.isClosed
                                  ? "Collaboration resolved/closed"
                                  : conv.isChatUnlocked
                                  ? "Chat unlocked — say hello"
                                  : "Awaiting creator acceptance")}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          <span className="text-[10px] text-muted-foreground">
                            {formatRelativeTime(
                              conv.lastMessageAt || conv.updatedAt
                            )}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {conv.unreadCount > 0 && (
                              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white tabular-nums">
                                {conv.unreadCount}
                              </span>
                            )}
                            <span
                              role="button"
                              tabIndex={0}
                              aria-label="Delete chat"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget(conv);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setDeleteTarget(conv);
                                }
                              }}
                              className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </span>
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Active Thread Pane (Strict 3-part viewport-locked flex column) */}
        <div
          className={`flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background/40 ${
            conversationId ? "flex" : "hidden md:flex"
          }`}
        >
          {!conversationId ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <MessageSquare className="h-10 w-10 text-muted-foreground/40" />
              <h2 className="mt-3 font-heading text-base font-semibold text-foreground">
                Select a conversation
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Choose a campaign thread on the left to view messages.
              </p>
            </div>
          ) : (
            <>
              {/* Part 1: Pinned Header + Campaign Brief (`shrink-0`) */}
              <div className="shrink-0 space-y-2 border-b border-border bg-card px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="md:hidden"
                      onClick={() => navigate("/messages")}
                      aria-label="Back to conversations"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </Button>
                    <div className="min-w-0">
                      <h2 className="truncate font-heading text-sm font-semibold text-foreground">
                        {isBusinessUser
                          ? activeConv?.influencerProfileId?.displayName ||
                            "Creator"
                          : activeConv?.userId?.name || "Promoter"}
                      </h2>
                      <p className="truncate text-xs text-muted-foreground">
                        {campaign?.title}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {canInfluencerResolve && (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => setResolveOpen(true)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                        Mark Resolved / Close Chat
                      </Button>
                    )}
                    {campaign?.status && (
                      <Badge variant={statusMeta.variant || "secondary"}>
                        {statusMeta.label || campaign.status}
                      </Badge>
                    )}
                  </div>
                </div>

                {campaign && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-inset px-3 py-1.5 text-[11px] text-muted-foreground">
                    <span className="font-semibold text-text-secondary">
                      Campaign Brief:
                    </span>
                    <span>
                      {campaign.promotionMode === "PHYSICAL_VISIT"
                        ? "Physical Visit"
                        : "Online Only"}
                    </span>
                    {campaign.budgetINR ? (
                      <>
                        <span>•</span>
                        <span className="tabular-nums">
                          Budget {formatINR(campaign.budgetINR)}
                        </span>
                      </>
                    ) : null}
                    {campaign.targetDate && (
                      <>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-primary" />
                          {new Date(campaign.targetDate).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                          {campaign.expectedTime ? ` ${campaign.expectedTime}` : ""}
                        </span>
                      </>
                    )}
                    {!campaign.targetDate && campaign.expectedTime && (
                      <>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-primary" />
                          {campaign.expectedTime}
                        </span>
                      </>
                    )}
                    {campaign.eventLocation && (
                      <>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-primary" />
                          <span className="max-w-[200px] truncate">
                            {campaign.eventLocation}
                          </span>
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Part 2: ONLY Scrollable Message Stream (`flex-1 min-h-0 overflow-y-auto`) */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
                {loadingMessages ? (
                  <div className="space-y-3">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <Skeleton key={i} className="h-12 w-2/3 rounded-xl" />
                    ))}
                  </div>
                ) : messages.length === 0 ? (
                  <div className="py-14 text-center text-xs text-muted-foreground">
                    No messages yet. Keep communication strictly professional and
                    campaign-focused.
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine =
                      String(msg.senderId) === String(user?._id);
                    const attachments = Array.isArray(msg.attachments)
                      ? msg.attachments
                      : [];

                    return (
                      <div
                        key={msg._id}
                        className={`flex items-end gap-1.5 ${
                          isMine ? "justify-end" : "justify-start"
                        }`}
                      >
                        <div
                          className={`max-w-[78%] space-y-2 rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                            isMine
                              ? "rounded-br-sm bg-gradient-to-br from-indigo-500 to-indigo-600 text-white"
                              : "rounded-bl-sm border border-border bg-card text-text-secondary"
                          }`}
                        >
                          {attachments.length > 0 && (
                            <div className="space-y-2">
                              {attachments.map((att, idx) => {
                                const src = resolveAttachmentUrl(att.url);
                                const isImage = String(att.mimeType || "").startsWith(
                                  "image/"
                                );
                                if (isImage) {
                                  return (
                                    <button
                                      key={`${att.url}-${idx}`}
                                      type="button"
                                      onClick={() =>
                                        setPreviewImage({
                                          src,
                                          name: att.originalName,
                                        })
                                      }
                                      className="block overflow-hidden rounded-xl border border-white/15"
                                    >
                                      <img
                                        src={src}
                                        alt={att.originalName || "Attachment"}
                                        className="max-h-60 w-auto max-w-full object-cover transition-transform hover:scale-[1.02]"
                                      />
                                    </button>
                                  );
                                }
                                return (
                                  <a
                                    key={`${att.url}-${idx}`}
                                    href={src}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    download={att.originalName}
                                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition-colors ${
                                      isMine
                                        ? "border-white/25 bg-white/10 text-white hover:bg-white/20"
                                        : "border-border bg-inset text-foreground hover:bg-muted"
                                    }`}
                                  >
                                    <FileText className="h-4 w-4 shrink-0" />
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate font-medium">
                                        {att.originalName || "Document.pdf"}
                                      </p>
                                      <p className="text-[10px] opacity-75">
                                        {formatBytes(att.size)}
                                      </p>
                                    </div>
                                    <Download className="h-3.5 w-3.5 shrink-0" />
                                  </a>
                                );
                              })}
                            </div>
                          )}

                          {msg.content && (
                            <p className="whitespace-pre-wrap break-words leading-relaxed">
                              {msg.content}
                            </p>
                          )}

                          <p
                            className={`text-[10px] ${
                              isMine
                                ? "text-right text-indigo-100/75"
                                : "text-muted-foreground"
                            }`}
                          >
                            {formatRelativeTime(msg.createdAt)}
                          </p>
                        </div>

                        {!isMine && (
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <button
                                  type="button"
                                  className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                                  aria-label="Message options"
                                />
                              }
                            >
                              <MoreVertical className="h-3.5 w-3.5" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start">
                              <DropdownMenuItem
                                onClick={() => setReportTarget(msg)}
                                className="cursor-pointer text-destructive focus:text-destructive"
                              >
                                <Flag className="mr-2 h-3.5 w-3.5" />
                                Report Message
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Part 3: Pinned Bottom Composer Bar (`shrink-0`) */}
              <div className="shrink-0 space-y-2 border-t border-border bg-card p-3">
                {isThreadClosed ? (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-600 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      This collaboration has been marked resolved/closed. You can
                      start a new request anytime from the creator&apos;s profile.
                    </span>
                  </div>
                ) : (
                  <>
                    {isBanned && (
                      <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/12 px-3.5 py-2.5 text-xs text-destructive">
                        <Ban className="h-4 w-4 shrink-0" />
                        <span>
                          Your account has been permanently banned for repeated
                          policy violations.
                        </span>
                      </div>
                    )}

                    {!isBanned && isTimedOut && (
                      <div
                        className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                          strikeCount >= 2
                            ? "border-orange-500/40 bg-orange-500/12 text-orange-500 dark:text-orange-300"
                            : "border-amber-500/35 bg-amber-500/12 text-amber-600 dark:text-amber-300"
                        }`}
                      >
                        <Clock className="h-4 w-4 shrink-0" />
                        <span className="tabular-nums">
                          <strong>
                            Strike {strikeCount}/3 • Chat timeout ends in{" "}
                            {formatCountdown(timeoutEndMs)}
                          </strong>
                          {strikeCount >= 2
                            ? " — Next strike is a permanent ban forever."
                            : "."}
                        </span>
                      </div>
                    )}

                    {!isBanned && !isTimedOut && isLockedForBusiness && (
                      <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/12 px-3.5 py-2.5 text-xs text-amber-600 dark:text-amber-300">
                        <Lock className="h-4 w-4 shrink-0" />
                        <span>
                          Chat unlocks once the influencer accepts your request.
                        </span>
                      </div>
                    )}

                    {composerError?.status === 429 && (
                      <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/12 px-3.5 py-2.5 text-xs text-amber-600 dark:text-amber-300">
                        <Clock className="h-4 w-4 shrink-0" />
                        <span>{composerError.message}</span>
                      </div>
                    )}

                    {composerError?.status === 400 && (
                      <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/12 px-3.5 py-2.5 text-xs text-destructive">
                        <ShieldAlert className="h-4 w-4 shrink-0" />
                        <span>{composerError.message}</span>
                      </div>
                    )}

                    {pendingFiles.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {pendingFiles.map((file, idx) => (
                          <div
                            key={`${file.name}-${idx}`}
                            className="inline-flex max-w-[220px] items-center gap-1.5 rounded-lg border border-border bg-inset px-2.5 py-1 text-[11px] text-foreground"
                          >
                            <FileText className="h-3.5 w-3.5 shrink-0 text-primary" />
                            <span className="truncate">{file.name}</span>
                            <span className="shrink-0 text-[10px] text-muted-foreground">
                              ({formatBytes(file.size)})
                            </span>
                            <button
                              type="button"
                              onClick={() => removePendingFile(idx)}
                              aria-label={`Remove ${file.name}`}
                              className="ml-0.5 text-muted-foreground hover:text-destructive"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={handleSend} className="flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        className="hidden"
                        onChange={handleSelectFiles}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-lg"
                        disabled={
                          isComposerDisabled ||
                          pendingFiles.length >= MAX_FILES_PER_MESSAGE
                        }
                        onClick={() => fileInputRef.current?.click()}
                        aria-label="Attach image or PDF"
                      >
                        <Paperclip className="h-4 w-4" />
                      </Button>

                      <Input
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        disabled={isComposerDisabled}
                        placeholder={
                          isTimedOut
                            ? "Sending paused during active chat timeout..."
                            : isLockedForBusiness
                            ? "Chat locked until creator accepts..."
                            : "Write a professional campaign message..."
                        }
                        className="h-10"
                      />
                      <Button
                        type="submit"
                        variant="primary"
                        size="icon-lg"
                        disabled={
                          isComposerDisabled ||
                          (!draft.trim() && pendingFiles.length === 0)
                        }
                        aria-label="Send message"
                      >
                        {sending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                      </Button>
                    </form>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Confirm Delete Chat Dialog (Context-Aware) */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        {(() => {
          const targetStatus = String(
            deleteTarget?.collaborationRequestId?.status || ""
          ).toUpperCase();
          const isTargetCompleted = targetStatus === "COMPLETED";
          const description = isTargetCompleted
            ? "This removes the chat from your inbox only. Once both sides delete it, all messages and files are permanently erased from the database."
            : isInfluencerUser
            ? "This chat is still active. Deleting it will permanently erase the conversation for BOTH you and the business and close this collaboration."
            : "This chat is still active. Deleting it will remove it from your inbox and close the collaboration (moving it out of Active).";

          return (
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Delete Chat?</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button
                  variant="outline"
                  disabled={deletingConv}
                  onClick={() => setDeleteTarget(null)}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={deletingConv}
                  onClick={handleConfirmDeleteConversation}
                >
                  {deletingConv && <Loader2 className="h-4 w-4 animate-spin" />}
                  Delete Chat
                </Button>
              </DialogFooter>
            </DialogContent>
          );
        })()}
      </Dialog>

      {/* Confirm Resolve / Close Chat Dialog */}
      <Dialog open={resolveOpen} onOpenChange={setResolveOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Mark collaboration resolved?</DialogTitle>
            <DialogDescription>
              This marks &ldquo;{campaign?.title}&rdquo; as completed and closes
              this thread for new messages. The business user can send a fresh
              request later if needed.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResolveOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={resolving}
              onClick={handleResolveChat}
            >
              {resolving && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm Resolve &amp; Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Image Preview Modal */}
      <Dialog
        open={Boolean(previewImage)}
        onOpenChange={(open) => !open && setPreviewImage(null)}
      >
        <DialogContent className="max-w-3xl p-4">
          <DialogHeader>
            <DialogTitle className="truncate text-sm">
              {previewImage?.name || "Attachment preview"}
            </DialogTitle>
          </DialogHeader>
          {previewImage?.src && (
            <img
              src={previewImage.src}
              alt={previewImage.name || "Attachment"}
              className="mx-auto max-h-[75vh] w-auto rounded-xl object-contain"
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Report Message Dialog */}
      <Dialog
        open={Boolean(reportTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setReportTarget(null);
            setReportReason("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-destructive/15 text-destructive">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <DialogTitle>Report Harmful Message</DialogTitle>
            <DialogDescription>
              Reported messages are reviewed by moderation and permanently purged
              if they violate our business-only conduct rules.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleReportSubmit} className="space-y-4">
            <Textarea
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe the issue (e.g., abusive language, spam, scam)..."
              required
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReportTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={reporting}>
                {reporting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Report
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
