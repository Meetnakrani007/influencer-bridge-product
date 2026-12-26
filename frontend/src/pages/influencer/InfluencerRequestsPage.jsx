import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Calendar,
  Check,
  CheckCheck,
  Clock,
  Inbox,
  Loader2,
  MapPin,
  MessageSquare,
  X,
} from "lucide-react";
import { useSocket } from "@/context/SocketContext";
import { collaborationService } from "@/services/collaboration.service";
import { COLLAB_STATUS_META } from "@/constants/enums";
import {
  formatINR,
  formatRelativeTime,
  getApiErrorMessage,
} from "@/utils/formatters";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import DealCard, {
  DEAL_DESTRUCTIVE_GLASS_BTN,
  DEAL_MUTED_GLASS_BTN,
  DEAL_PRIMARY_GLASS_BTN,
  DEAL_SECONDARY_GLASS_BTN,
  formatTime12Hour,
} from "@/components/cards/DealCard";
import { FadeUp } from "@/components/common/MotionPrimitives";

const VALID_TABS = new Set(["NEW", "ACTIVE", "COMPLETED", "DECLINED"]);

function deduplicateById(items) {
  const map = new Map();
  for (const item of items || []) {
    if (item?._id && !map.has(String(item._id))) {
      map.set(String(item._id), item);
    }
  }
  return Array.from(map.values());
}

function isDeclinedReq(req) {
  const status = String(req?.status || "").toUpperCase();
  return status === "REJECTED" || status === "DECLINED";
}

function isCompletedOrClosedReq(req) {
  const status = String(req?.status || "").toUpperCase();
  const sharedStatus = String(req?.sharedStatus || "").toUpperCase();
  return (
    status === "COMPLETED" ||
    status === "ARCHIVED" ||
    sharedStatus === "COMPLETED" ||
    req?.conversation?.isClosed === true ||
    req?.conversation?.status === "CLOSED" ||
    req?.conversationIsClosed === true
  );
}

export default function InfluencerRequestsPage() {
  const { socket } = useSocket();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTabRaw = searchParams.get("tab")?.toUpperCase();
  const initialTab =
    urlTabRaw && VALID_TABS.has(urlTabRaw) ? urlTabRaw : "NEW";

  const [tab, setTab] = useState(initialTab);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState(null);
  const [declineTarget, setDeclineTarget] = useState(null);
  const [inspectTarget, setInspectTarget] = useState(null);

  const hasAutoSelectedRef = useRef(
    Boolean(urlTabRaw && VALID_TABS.has(urlTabRaw))
  );
  const userPickedTabRef = useRef(false);

  const handleTabChange = (nextTab) => {
    if (!VALID_TABS.has(nextTab)) return;
    userPickedTabRef.current = true;
    setTab(nextTab);
    const next = new URLSearchParams(searchParams);
    next.set("tab", nextTab.toLowerCase());
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    const param = searchParams.get("tab")?.toUpperCase();
    if (param && VALID_TABS.has(param)) {
      setTab(param);
    }
  }, [searchParams]);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const data = await collaborationService.listIncomingRequests({
        page: 1,
        limit: 50,
      });
      setRequests(deduplicateById(data?.items || []));
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load incoming requests"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  // Live Socket.io sync for status updates & new requests
  useEffect(() => {
    if (!socket) return;
    const handleNew = () => loadRequests();
    const handleStatusUpdate = (payload) => {
      if (!payload?.requestId) {
        loadRequests();
        return;
      }
      setRequests((prev) => {
        const exists = prev.some(
          (r) => String(r._id) === String(payload.requestId)
        );
        if (!exists) {
          loadRequests();
          return prev;
        }
        return prev.map((r) => {
          if (String(r._id) !== String(payload.requestId)) return r;
          const nextStatus = payload.status || r.status;
          const nextClosed = Boolean(
            payload.isClosed ??
              payload.conversationStatus === "CLOSED" ??
              ["COMPLETED", "REJECTED", "DECLINED", "ARCHIVED"].includes(
                String(nextStatus).toUpperCase()
              )
          );
          return {
            ...r,
            status: nextStatus,
            isChatUnlocked: payload.isChatUnlocked ?? r.isChatUnlocked,
            conversationIsClosed: nextClosed,
            canOpenChat:
              payload.canOpenChat !== undefined
                ? Boolean(payload.canOpenChat)
                : payload.chatDeletedForBoth
                ? false
                : r.canOpenChat,
            conversation: r.conversation
              ? {
                  ...r.conversation,
                  isClosed: nextClosed,
                  status: nextClosed ? "CLOSED" : "OPEN",
                  isChatUnlocked:
                    payload.isChatUnlocked ?? r.conversation.isChatUnlocked,
                  canOpenChat:
                    payload.canOpenChat !== undefined
                      ? Boolean(payload.canOpenChat)
                      : payload.chatDeletedForBoth
                      ? false
                      : r.conversation.canOpenChat,
                }
              : r.conversation,
          };
        });
      });
    };

    const handleDeletedEvent = (payload) => {
      const deletedConvId = String(payload?.conversationId || "");
      const deletedReqId = String(payload?.requestId || "");
      if (!deletedConvId && !deletedReqId) return;

      setRequests((prev) =>
        prev.filter((r) => {
          const matchesReq = deletedReqId && String(r._id) === deletedReqId;
          const matchesConv =
            deletedConvId && String(r.conversationId || "") === deletedConvId;
          return !matchesReq && !matchesConv;
        })
      );
    };

    socket.on("notification:new", handleNew);
    socket.on("request:status_updated", handleStatusUpdate);
    socket.on("conversation:deleted", handleDeletedEvent);
    socket.on("collaboration:deleted", handleDeletedEvent);
    return () => {
      socket.off("notification:new", handleNew);
      socket.off("request:status_updated", handleStatusUpdate);
      socket.off("conversation:deleted", handleDeletedEvent);
      socket.off("collaboration:deleted", handleDeletedEvent);
    };
  }, [socket, loadRequests]);

  const { newList, activeList, completedList, declinedList } = useMemo(() => {
    const unique = deduplicateById(requests).filter((req) => {
      const st = String(req?.status || "").toUpperCase();
      if (
        ["IN_DISCUSSION", "ACCEPTED", "COMPLETED", "DECLINED", "REJECTED"].includes(
          st
        ) &&
        req?.canOpenChat === false
      ) {
        return false;
      }
      return true;
    });
    const nextNew = [];
    const nextActive = [];
    const nextCompleted = [];
    const nextDeclined = [];

    for (const req of unique) {
      const status = String(req?.status || "").toUpperCase();
      if (isDeclinedReq(req)) {
        nextDeclined.push(req);
      } else if (isCompletedOrClosedReq(req)) {
        nextCompleted.push(req);
      } else if (["IN_DISCUSSION", "ACCEPTED"].includes(status)) {
        nextActive.push(req);
      } else if (["REQUESTED", "VIEWED"].includes(status)) {
        nextNew.push(req);
      }
    }

    return {
      newList: nextNew,
      activeList: nextActive,
      completedList: nextCompleted,
      declinedList: nextDeclined,
    };
  }, [requests]);

  // Auto-switch to "In Discussion & Accepted" once on initial load if New is empty and Active has items
  useEffect(() => {
    if (loading || hasAutoSelectedRef.current || userPickedTabRef.current) return;
    hasAutoSelectedRef.current = true;
    if (newList.length === 0 && activeList.length > 0) {
      setTab("ACTIVE");
    }
  }, [loading, newList.length, activeList.length]);

  const handleInspect = async (req) => {
    setInspectTarget(req);
    if (req.status === "REQUESTED") {
      try {
        await collaborationService.getRequestById(req._id);
        setRequests((prev) =>
          prev.map((r) => (r._id === req._id ? { ...r, status: "VIEWED" } : r))
        );
      } catch {
        // Non-blocking auto-view
      }
    }
  };

  const updateStatus = async (reqId, status) => {
    setActingId(reqId);
    try {
      const res = await collaborationService.updateStatus(reqId, { status });
      const nextClosed = Boolean(
        res?.isClosed ?? ["COMPLETED", "REJECTED", "ARCHIVED"].includes(status)
      );
      setRequests((prev) =>
        prev.map((r) =>
          r._id === reqId
            ? {
                ...r,
                status,
                isChatUnlocked: res?.isChatUnlocked ?? r.isChatUnlocked,
                conversationIsClosed: nextClosed,
                conversation: r.conversation
                  ? {
                      ...r.conversation,
                      isClosed: nextClosed,
                      status: nextClosed ? "CLOSED" : "OPEN",
                      isChatUnlocked:
                        res?.isChatUnlocked ?? r.conversation.isChatUnlocked,
                    }
                  : r.conversation,
              }
            : r
        )
      );
      toast.success(
        `Status updated to ${COLLAB_STATUS_META[status]?.label || status}`
      );
      if (declineTarget?._id === reqId) setDeclineTarget(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not update request status"));
    } finally {
      setActingId(null);
    }
  };

  const filtered =
    tab === "NEW"
      ? newList
      : tab === "ACTIVE"
      ? activeList
      : tab === "COMPLETED"
      ? completedList
      : declinedList;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <FadeUp className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Incoming Requests
        </h1>
        <p className="text-sm text-muted-foreground">
          Review campaign briefs, accept deals to unlock chat, and update status
          live.
        </p>
      </FadeUp>

      <Tabs value={tab} onValueChange={handleTabChange}>
        <TabsList className="flex h-auto flex-wrap gap-1 rounded-xl border border-border bg-card p-1">
          <TabsTrigger value="NEW" className="rounded-lg px-3 py-1.5 text-xs">
            New ({newList.length})
          </TabsTrigger>
          <TabsTrigger value="ACTIVE" className="rounded-lg px-3 py-1.5 text-xs">
            In Discussion &amp; Accepted ({activeList.length})
          </TabsTrigger>
          <TabsTrigger
            value="COMPLETED"
            className="rounded-lg px-3 py-1.5 text-xs"
          >
            Completed ({completedList.length})
          </TabsTrigger>
          <TabsTrigger
            value="DECLINED"
            className="rounded-lg px-3 py-1.5 text-xs"
          >
            Declined ({declinedList.length})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-64 w-full rounded-2xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center space-y-2">
          <Inbox className="mx-auto h-9 w-9 text-muted-foreground/50" />
          <p className="text-sm font-medium text-foreground">
            No requests in this tab yet
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {filtered.map((req) => {
            const isBusy = actingId === req._id;
            const isClosed = isCompletedOrClosedReq(req);
            const isDeclined = isDeclinedReq(req);
            const isNew =
              !isClosed &&
              !isDeclined &&
              ["REQUESTED", "VIEWED"].includes(req.status);
            const isActive =
              !isClosed &&
              !isDeclined &&
              ["IN_DISCUSSION", "ACCEPTED"].includes(req.status);
            const businessName = req.userId?.name || "Business User";
            const statusLabel =
              COLLAB_STATUS_META[req.status]?.label || req.status;

            const canOpenChat = Boolean(
              req.conversationId && req.canOpenChat !== false
            );

            let actionsNode = null;
            if (isNew) {
              actionsNode = (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => updateStatus(req._id, "ACCEPTED")}
                    className={DEAL_PRIMARY_GLASS_BTN}
                  >
                    {isBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    <span>Accept &amp; Open Chat</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setDeclineTarget(req)}
                    className={DEAL_DESTRUCTIVE_GLASS_BTN}
                  >
                    <X className="h-4 w-4" />
                    <span>Decline</span>
                  </button>
                </div>
              );
            } else if (isActive) {
              actionsNode = (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {canOpenChat ? (
                    <Link
                      to={`/messages/${req.conversationId}`}
                      className={DEAL_PRIMARY_GLASS_BTN}
                    >
                      <MessageSquare className="h-4 w-4" />
                      <span>Open Chat</span>
                    </Link>
                  ) : (
                    <span className={DEAL_MUTED_GLASS_BTN}>
                      <MessageSquare className="h-4 w-4" />
                      <span>Chat Deleted</span>
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => updateStatus(req._id, "COMPLETED")}
                    className={DEAL_SECONDARY_GLASS_BTN}
                  >
                    {isBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCheck className="h-4 w-4" />
                    )}
                    <span>Mark Completed</span>
                  </button>
                </div>
              );
            } else if (canOpenChat) {
              actionsNode = (
                <Link
                  to={`/messages/${req.conversationId}`}
                  className={DEAL_SECONDARY_GLASS_BTN}
                >
                  <MessageSquare className="h-4 w-4" />
                  <span>View Chat History</span>
                </Link>
              );
            } else {
              actionsNode = (
                <span className={DEAL_MUTED_GLASS_BTN}>
                  <MessageSquare className="h-4 w-4" />
                  <span>Chat Deleted</span>
                </span>
              );
            }

            return (
              <DealCard
                key={req._id}
                title={req.title}
                subtitle={`From ${businessName} • ${formatRelativeTime(
                  req.createdAt
                )}`}
                avatarName={businessName}
                status={req.status}
                statusLabel={statusLabel}
                budgetINR={req.budgetINR}
                promotionMode={req.promotionMode}
                targetDate={req.targetDate}
                expectedTime={req.expectedTime}
                eventLocation={req.eventLocation}
                brief={req.campaignBrief}
                onViewBrief={() => handleInspect(req)}
                actions={actionsNode}
              />
            );
          })}
        </div>
      )}

      {/* Inspect Brief Modal */}
      <Dialog
        open={Boolean(inspectTarget)}
        onOpenChange={(open) => !open && setInspectTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{inspectTarget?.title}</DialogTitle>
            <DialogDescription>
              From {inspectTarget?.userId?.name || "Business User"} •{" "}
              {inspectTarget?.promotionMode === "PHYSICAL_VISIT"
                ? "Physical Visit"
                : "Online Only"}
              {inspectTarget?.budgetINR
                ? ` • Budget ${formatINR(inspectTarget.budgetINR)}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {(inspectTarget?.targetDate ||
            inspectTarget?.expectedTime ||
            inspectTarget?.eventLocation) && (
            <div className="flex flex-wrap gap-2 rounded-xl border border-border bg-inset px-3.5 py-2.5 text-xs text-text-secondary">
              {inspectTarget?.targetDate && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-primary" />
                  {new Date(inspectTarget.targetDate).toLocaleDateString(
                    "en-IN",
                    {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    }
                  )}
                </span>
              )}
              {inspectTarget?.expectedTime && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-primary" />
                  {formatTime12Hour(inspectTarget.expectedTime)}
                </span>
              )}
              {inspectTarget?.eventLocation && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  {inspectTarget.eventLocation}
                </span>
              )}
            </div>
          )}
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-text-secondary">
            {inspectTarget?.campaignBrief}
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInspectTarget(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Decline Confirmation Dialog */}
      <Dialog
        open={Boolean(declineTarget)}
        onOpenChange={(open) => !open && setDeclineTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Decline this request?</DialogTitle>
            <DialogDescription>
              The requester will be notified that &ldquo;{declineTarget?.title}
              &rdquo; was declined.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeclineTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={actingId === declineTarget?._id}
              onClick={() => updateStatus(declineTarget._id, "REJECTED")}
            >
              Confirm Decline
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
