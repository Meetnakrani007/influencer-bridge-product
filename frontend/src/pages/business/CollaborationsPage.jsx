import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Briefcase,
  Calendar,
  Clock,
  MapPin,
  MessageSquare,
  Pencil,
} from "lucide-react";
import { useSocket } from "@/context/SocketContext";
import { collaborationService } from "@/services/collaboration.service";
import {
  COLLAB_STATUS_META,
  USER_PRIVATE_STATUS_LABELS,
} from "@/constants/enums";
import {
  capitalizeWords,
  formatINR,
  formatRelativeTime,
  getApiErrorMessage,
} from "@/utils/formatters";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button, buttonVariants } from "@/components/ui/button";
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
  DEAL_MUTED_GLASS_BTN,
  DEAL_PRIMARY_GLASS_BTN,
  DEAL_SECONDARY_GLASS_BTN,
  formatTime12Hour,
} from "@/components/cards/DealCard";
import PrivateStatusModal from "@/components/chat/PrivateStatusModal";
import { FadeUp } from "@/components/common/MotionPrimitives";

const VALID_TABS = new Set(["REQUESTED", "ACTIVE", "COMPLETED", "CLOSED"]);

function resolveTabFromParam(rawParam) {
  const upper = String(rawParam || "").toUpperCase();
  if (upper === "ARCHIVED" || upper === "DECLINED") return "CLOSED";
  return VALID_TABS.has(upper) ? upper : "REQUESTED";
}

function getEffectiveCollabStatus(collab) {
  const privateStatus = String(
    collab?.userPrivateStatus || collab?.privateStatus || ""
  )
    .trim()
    .toUpperCase();
  const serverStatus = String(collab?.status || "").trim().toUpperCase();
  const sharedStatus = String(collab?.sharedStatus || "").trim().toUpperCase();
  const isConvClosed =
    collab?.conversation?.isClosed === true ||
    collab?.conversation?.status === "CLOSED" ||
    collab?.conversationIsClosed === true;

  if (privateStatus && privateStatus !== "NONE") {
    if (
      ["NO_LONGER_INTERESTED", "NOT_AVAILABLE", "DECLINED", "REJECTED", "CLOSED"].includes(
        privateStatus
      )
    ) {
      return {
        key: privateStatus,
        label: USER_PRIVATE_STATUS_LABELS[privateStatus] || "Closed",
        tab: "CLOSED",
      };
    }
    if (privateStatus === "COMPLETED") {
      return {
        key: "COMPLETED",
        label: "Completed",
        tab: "COMPLETED",
      };
    }
    if (
      ["IN_TALKS", "QUOTE_RECEIVED", "BOOKED", "ACTIVE", "IN_DISCUSSION"].includes(
        privateStatus
      )
    ) {
      return {
        key: privateStatus,
        label:
          USER_PRIVATE_STATUS_LABELS[privateStatus] ||
          COLLAB_STATUS_META[privateStatus]?.label ||
          "Active",
        tab: "ACTIVE",
      };
    }
  }

  if (serverStatus === "COMPLETED" || sharedStatus === "COMPLETED") {
    return {
      key: "COMPLETED",
      label: "Completed",
      tab: "COMPLETED",
    };
  }
  if (["DECLINED", "REJECTED", "ARCHIVED"].includes(serverStatus)) {
    return {
      key: serverStatus,
      label: COLLAB_STATUS_META[serverStatus]?.label || "Declined",
      tab: "CLOSED",
    };
  }
  if (isConvClosed) {
    return {
      key: "COMPLETED",
      label: "Completed",
      tab: "COMPLETED",
    };
  }
  if (["IN_DISCUSSION", "ACCEPTED"].includes(serverStatus)) {
    return {
      key: serverStatus,
      label: COLLAB_STATUS_META[serverStatus]?.label || serverStatus,
      tab: "ACTIVE",
    };
  }
  return {
    key: serverStatus || "REQUESTED",
    label: COLLAB_STATUS_META[serverStatus]?.label || "Requested",
    tab: "REQUESTED",
  };
}

function deduplicateById(items) {
  const map = new Map();
  for (const item of items || []) {
    if (item?._id && !map.has(String(item._id))) {
      map.set(String(item._id), item);
    }
  }
  return Array.from(map.values());
}

export default function CollaborationsPage() {
  const { socket } = useSocket();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState(() =>
    resolveTabFromParam(searchParams.get("tab"))
  );
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingRequest, setEditingRequest] = useState(null);
  const [inspectTarget, setInspectTarget] = useState(null);

  const isLegacySavedParam =
    searchParams.get("tab")?.toLowerCase() === "saved";

  useEffect(() => {
    const raw = searchParams.get("tab");
    if (raw?.toLowerCase() === "saved") return;
    const resolved = resolveTabFromParam(raw);
    setActiveTab((prev) => (prev === resolved ? prev : resolved));
    if (raw && raw.toLowerCase() === "archived") {
      const next = new URLSearchParams(searchParams);
      next.set("tab", "active");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleTabChange = (nextTab) => {
    const safeTab = VALID_TABS.has(nextTab) ? nextTab : "ACTIVE";
    setActiveTab(safeTab);
    const next = new URLSearchParams(searchParams);
    if (safeTab === "REQUESTED") {
      next.delete("tab");
    } else {
      next.set("tab", safeTab.toLowerCase());
    }
    setSearchParams(next, { replace: true });
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const reqRes = await collaborationService.listMyRequests({
        page: 1,
        limit: 50,
      });
      setRequests(deduplicateById(reqRes?.items || []));
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load collaborations"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isLegacySavedParam) return;
    loadData();
  }, [loadData, isLegacySavedParam]);

  // Live Socket.io sync so completed/closed/accepted threads move tabs instantly
  useEffect(() => {
    if (!socket) return;
    const handleStatusUpdate = (payload) => {
      if (!payload?.requestId) {
        loadData();
        return;
      }
      setRequests((prev) => {
        const exists = prev.some(
          (r) => String(r._id) === String(payload.requestId)
        );
        if (!exists) {
          loadData();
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

    socket.on("request:status_updated", handleStatusUpdate);
    socket.on("conversation:deleted", handleDeletedEvent);
    socket.on("collaboration:deleted", handleDeletedEvent);
    return () => {
      socket.off("request:status_updated", handleStatusUpdate);
      socket.off("conversation:deleted", handleDeletedEvent);
      socket.off("collaboration:deleted", handleDeletedEvent);
    };
  }, [socket, loadData]);

  const handlePrivateUpdated = (updatedReq) => {
    setRequests((prev) =>
      prev.map((r) =>
        r._id === updatedReq._id
          ? {
              ...r,
              userPrivateStatus: updatedReq.userPrivateStatus,
              userPrivateNote: updatedReq.userPrivateNote,
            }
          : r
      )
    );
  };

  const { requestedList, activeList, completedList, closedList, tabCounts } =
    useMemo(() => {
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
      const requested = [];
      const active = [];
      const completed = [];
      const closed = [];

      for (const req of unique) {
        const eff = getEffectiveCollabStatus(req);
        if (eff.tab === "CLOSED") {
          closed.push(req);
        } else if (eff.tab === "COMPLETED") {
          completed.push(req);
        } else if (eff.tab === "ACTIVE") {
          active.push(req);
        } else {
          requested.push(req);
        }
      }

      return {
        requestedList: requested,
        activeList: active,
        completedList: completed,
        closedList: closed,
        tabCounts: {
          requested: requested.length,
          active: active.length,
          completed: completed.length,
          closed: closed.length,
        },
      };
    }, [requests]);

  const renderRequestList = (list, bucket, emptyText) => {
    if (loading) {
      return (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-64 w-full rounded-2xl" />
          ))}
        </div>
      );
    }

    if (list.length === 0) {
      return (
        <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center space-y-3">
          <Briefcase className="mx-auto h-9 w-9 text-muted-foreground/50" />
          <p className="text-sm font-medium text-foreground">{emptyText}</p>
          <Link
            to="/explore"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Explore Creators
          </Link>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {list.map((req) => {
          const inf = req.influencerId || {};
          const creatorName = inf.displayName || "Creator";
          const cityPart = capitalizeWords(inf?.location?.city || "");
          const subtitle = [
            creatorName,
            cityPart,
            formatRelativeTime(req.createdAt),
          ]
            .filter(Boolean)
            .join(" • ");
          const effectiveStatus = getEffectiveCollabStatus(req);
          const privateLabel = req.userPrivateStatus
            ? USER_PRIVATE_STATUS_LABELS[req.userPrivateStatus] ||
              req.userPrivateStatus
            : null;

          const canOpenChat = Boolean(req.conversationId && req.canOpenChat !== false);

          let actionsNode = null;
          if (bucket === "ACTIVE") {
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
                  onClick={() => setEditingRequest(req)}
                  className={DEAL_SECONDARY_GLASS_BTN}
                >
                  <Pencil className="h-4 w-4" />
                  <span>Private Status</span>
                </button>
              </div>
            );
          } else if (bucket === "REQUESTED") {
            actionsNode = (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setEditingRequest(req)}
                  className={DEAL_SECONDARY_GLASS_BTN}
                >
                  <Pencil className="h-4 w-4" />
                  <span>Private Status</span>
                </button>
                <span className={DEAL_MUTED_GLASS_BTN}>
                  <Clock className="h-4 w-4" />
                  <span>Awaiting Reply</span>
                </span>
              </div>
            );
          } else {
            actionsNode = (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {canOpenChat ? (
                  <Link
                    to={`/messages/${req.conversationId}`}
                    className={DEAL_SECONDARY_GLASS_BTN}
                  >
                    <MessageSquare className="h-4 w-4" />
                    <span>View Chat</span>
                  </Link>
                ) : (
                  <span className={DEAL_MUTED_GLASS_BTN}>
                    <MessageSquare className="h-4 w-4" />
                    <span>Chat Deleted</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setEditingRequest(req)}
                  className={DEAL_SECONDARY_GLASS_BTN}
                >
                  <Pencil className="h-4 w-4" />
                  <span>Private Status</span>
                </button>
              </div>
            );
          }

          return (
            <DealCard
              key={req._id}
              title={req.title}
              subtitle={subtitle}
              avatarName={creatorName}
              avatarUrl={inf.avatarUrl}
              avatarLinkTo={inf._id ? `/creators/${inf._id}` : undefined}
              status={effectiveStatus.key}
              statusLabel={effectiveStatus.label}
              budgetINR={req.budgetINR}
              promotionMode={req.promotionMode}
              targetDate={req.targetDate}
              expectedTime={req.expectedTime}
              eventLocation={req.eventLocation}
              brief={req.campaignBrief}
              onViewBrief={() => setInspectTarget(req)}
              privateMeta={
                privateLabel || req.userPrivateNote
                  ? { label: privateLabel, note: req.userPrivateNote }
                  : null
              }
              actions={actionsNode}
            />
          );
        })}
      </div>
    );
  };

  if (isLegacySavedParam) {
    return <Navigate to="/saved" replace />;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      <FadeUp className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Collaborations
        </h1>
        <p className="text-sm text-muted-foreground">
          Track creator replies, open campaign chats, and keep private notes
          hidden from creators.
        </p>
      </FadeUp>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-5">
        <TabsList className="flex h-auto flex-wrap gap-1 rounded-xl border border-border bg-card p-1">
          <TabsTrigger value="REQUESTED" className="rounded-lg px-3 py-1.5 text-xs">
            Requested ({tabCounts.requested})
          </TabsTrigger>
          <TabsTrigger value="ACTIVE" className="rounded-lg px-3 py-1.5 text-xs">
            Active ({tabCounts.active})
          </TabsTrigger>
          <TabsTrigger value="COMPLETED" className="rounded-lg px-3 py-1.5 text-xs">
            Completed ({tabCounts.completed})
          </TabsTrigger>
          <TabsTrigger value="CLOSED" className="rounded-lg px-3 py-1.5 text-xs">
            Closed / Not Interested ({tabCounts.closed})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="REQUESTED">
          {renderRequestList(
            requestedList,
            "REQUESTED",
            "No pending or viewed requests right now."
          )}
        </TabsContent>

        <TabsContent value="ACTIVE">
          {renderRequestList(
            activeList,
            "ACTIVE",
            "No active discussions or accepted campaigns yet."
          )}
        </TabsContent>

        <TabsContent value="COMPLETED">
          {renderRequestList(
            completedList,
            "COMPLETED",
            "No completed collaborations yet."
          )}
        </TabsContent>

        <TabsContent value="CLOSED">
          {renderRequestList(
            closedList,
            "CLOSED",
            "No declined or closed collaborations."
          )}
        </TabsContent>
      </Tabs>

      {/* Inspect Brief Modal */}
      <Dialog
        open={Boolean(inspectTarget)}
        onOpenChange={(open) => !open && setInspectTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{inspectTarget?.title}</DialogTitle>
            <DialogDescription>
              {inspectTarget?.influencerId?.displayName || "Creator"} •{" "}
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

      <PrivateStatusModal
        open={Boolean(editingRequest)}
        onOpenChange={(open) => {
          if (!open) setEditingRequest(null);
        }}
        request={editingRequest}
        onUpdated={handlePrivateUpdated}
      />
    </div>
  );
}
