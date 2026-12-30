import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bookmark,
  Building2,
  Clock,
  Info,
  Link2,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Monitor,
  Phone,
  Radio,
  Send,
  ShieldCheck,
  UserCheck,
  Zap,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/context/SocketContext";
import { ROLES } from "@/constants/enums";
import { influencerService } from "@/services/influencer.service";
import { collaborationService } from "@/services/collaboration.service";
import { outreachService } from "@/services/outreach.service";
import { approachService } from "@/services/approach.service";
import CreatorReviewsSection from "@/components/reviews/CreatorReviewsSection";
import {
  buildWhatsAppUrl,
  capitalizeWords,
  formatFollowers,
  getApiErrorMessage,
  getInitials,
} from "@/utils/formatters";
import {
  formatLocationLabel,
  normalizeCreator,
} from "@/utils/normalizeCreator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import SendRequestModal from "@/components/chat/SendRequestModal";
import { FadeUp } from "@/components/common/MotionPrimitives";
import { PlatformIcon } from "@/components/common/PlatformIcon";

const LEFT_CARD_CLS =
  "rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6 dark:border-white/[0.08] dark:bg-[#111528] dark:shadow-[0_8px_30px_rgba(0,0,0,0.22)]";

const RECESSED_BOX_CLS =
  "rounded-xl border border-slate-200/80 bg-slate-50 dark:border-white/[0.07] dark:bg-[#0A0E1B]";

function getPlatformMeta(name) {
  const key = String(name || "").toLowerCase();
  if (key === "youtube") {
    return {
      label: "YouTube",
      badgeCls:
        "border-red-500/25 bg-red-500/10 text-red-600 dark:border-red-500/30 dark:bg-red-500/[0.14] dark:text-red-300",
      iconCls: "text-red-500 dark:text-red-400",
    };
  }
  if (key === "instagram") {
    return {
      label: "Instagram",
      badgeCls:
        "border-rose-500/25 bg-rose-500/10 text-rose-600 dark:border-rose-400/30 dark:bg-rose-500/[0.14] dark:text-rose-300",
      iconCls: "text-rose-500 dark:text-rose-400",
    };
  }
  return {
    label: capitalizeWords(key || "Social"),
    badgeCls:
      "border-indigo-500/25 bg-indigo-500/10 text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-200",
    iconCls: "text-indigo-500 dark:text-indigo-300",
  };
}

export default function CreatorProfilePage() {
  const { id } = useParams();
  const { isAuthenticated, user } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();

  const [influencer, setInfluencer] = useState(null);
  const [isSaved, setIsSaved] = useState(false);
  const [activeCollab, setActiveCollab] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [requestModalOpen, setRequestModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    influencerService
      .getById(id)
      .then((data) => {
        if (!active) return;
        const normalized = normalizeCreator(data);
        setInfluencer(normalized);
      })
      .catch((err) => {
        if (!active) return;
        setError(getApiErrorMessage(err, "Creator profile not found."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    if (isAuthenticated) {
      collaborationService
        .listSaved({ page: 1, limit: 50 })
        .then((data) => {
          if (!active) return;
          const found = (data?.items || []).some(
            (item) => (item?.influencer?._id || item?._id) === id
          );
          setIsSaved(found);
        })
        .catch(() => {});

      if (user?.role === ROLES.BUSINESS) {
        collaborationService
          .getActiveWith(id)
          .then((data) => {
            if (!active) return;
            setActiveCollab(data?.activeCollaboration || null);
          })
          .catch(() => {});
      } else {
        setActiveCollab(null);
      }
    } else {
      setActiveCollab(null);
    }

    return () => {
      active = false;
    };
  }, [id, isAuthenticated, user?.role]);

  // Real-time unlock if creator resolves/declines active request
  useEffect(() => {
    if (!socket || user?.role !== ROLES.BUSINESS) return;
    const handleStatusUpdate = (payload) => {
      if (activeCollab && String(payload?.requestId) === String(activeCollab.requestId)) {
        if (["COMPLETED", "REJECTED", "DECLINED", "ARCHIVED"].includes(payload?.status)) {
          setActiveCollab(null);
        } else {
          setActiveCollab((prev) =>
            prev
              ? {
                  ...prev,
                  status: payload?.status || prev.status,
                  isChatUnlocked: payload?.isChatUnlocked ?? prev.isChatUnlocked,
                }
              : prev
          );
        }
      }
    };
    const handleDeletedCollab = (payload) => {
      if (!activeCollab) return;
      const matchReq =
        payload?.requestId &&
        String(payload.requestId) === String(activeCollab.requestId);
      const matchConv =
        payload?.conversationId &&
        String(payload.conversationId) === String(activeCollab.conversationId);
      if (matchReq || matchConv) {
        setActiveCollab(null);
      }
    };

    socket.on("request:status_updated", handleStatusUpdate);
    socket.on("collaboration:deleted", handleDeletedCollab);
    socket.on("conversation:deleted", handleDeletedCollab);
    return () => {
      socket.off("request:status_updated", handleStatusUpdate);
      socket.off("collaboration:deleted", handleDeletedCollab);
      socket.off("conversation:deleted", handleDeletedCollab);
    };
  }, [socket, user?.role, activeCollab]);

  const handleToggleSave = async () => {
    if (!isAuthenticated) {
      toast("Sign in to bookmark creators");
      navigate("/login");
      return;
    }
    const prev = isSaved;
    setIsSaved(!prev);
    try {
      const res = await collaborationService.toggleSaved(id);
      setIsSaved(Boolean(res?.saved));
      window.dispatchEvent(new CustomEvent("ib:saved-updated"));
      toast.success(res?.saved ? "Creator saved" : "Removed from saved");
    } catch (err) {
      setIsSaved(prev);
      toast.error(getApiErrorMessage(err, "Could not update bookmark"));
    }
  };

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/creators/${id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Profile link copied!");
    } catch {
      toast.error("Could not copy link");
    }
  };

  const handleDirectOutreach = (channel, href) => {
    if (!influencer?._id) return;
    outreachService.logClick({ influencerId: influencer._id, channel });
    if (isAuthenticated && user?.role === ROLES.BUSINESS) {
      approachService.recordApproach(influencer._id);
    }
    if (href) {
      window.open(href, "_blank", "noopener,noreferrer");
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-8 w-32 rounded-xl" />
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-9 w-24 rounded-xl" />
            <Skeleton className="h-9 w-24 rounded-xl" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <Skeleton className="h-52 w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-32 w-full rounded-2xl" />
            <Skeleton className="h-44 w-full rounded-2xl" />
          </div>
          <div className="lg:col-span-4">
            <Skeleton className="h-80 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !influencer) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
        <AlertCircle className="mx-auto h-10 w-10 text-muted-foreground" />
        <h1 className="font-heading text-xl font-bold text-foreground">
          Creator not found
        </h1>
        <p className="text-sm text-muted-foreground">{error}</p>
        <Button variant="outline" onClick={() => navigate("/explore")}>
          Back to Explore
        </Button>
      </div>
    );
  }

  const contact = influencer.contact || {};
  const waUrl = buildWhatsAppUrl(contact.whatsappNumber, influencer.displayName);
  const responseLabel =
    influencer?.responseStats?.typicalResponseLabel || "New on platform";
  const isFastResponder =
    influencer?.responseStats?.avgResponseHours !== null &&
    influencer?.responseStats?.avgResponseHours !== undefined &&
    influencer.responseStats.avgResponseHours <= 24;

  const serviceableList = [
    influencer?.location?.city,
    ...(influencer?.location?.serviceableCities || []),
  ]
    .filter(Boolean)
    .filter((c, i, arr) => arr.indexOf(c) === i);

  const hasAnyContact = Boolean(
    waUrl ||
      contact.phoneNumber ||
      contact.businessEmail ||
      contact.instagramDmUrl ||
      contact.managerContact
  );

  const isActiveChat = Boolean(
    activeCollab &&
      (["IN_DISCUSSION", "ACCEPTED"].includes(activeCollab.status) ||
        activeCollab.isChatUnlocked)
  );
  const activeStatusLabel =
    activeCollab?.status === "ACCEPTED"
      ? "Accepted"
      : activeCollab?.status === "IN_DISCUSSION"
      ? "In Discussion"
      : "Active";

  const isInstantChat = influencer?.chatSettings?.mode === "INSTANT";

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      {/* Top Utility Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 pt-1">
        <Link
          to="/explore"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Explore</span>
        </Link>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 shadow-xs transition-all hover:bg-slate-50 active:scale-[0.98] dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:shadow-none dark:hover:border-white/20 dark:hover:bg-white/[0.08]"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>Share Link</span>
          </button>

          <button
            type="button"
            onClick={handleToggleSave}
            className={
              isSaved
                ? "inline-flex h-9 items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-3.5 text-xs font-medium text-indigo-700 transition-all hover:bg-indigo-500/25 active:scale-[0.98] dark:border-indigo-400/45 dark:bg-indigo-500/25 dark:text-white dark:hover:bg-indigo-500/35"
                : "inline-flex h-9 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 text-xs font-medium text-indigo-700 transition-all hover:bg-indigo-100 active:scale-[0.98] dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-100 dark:hover:border-indigo-300/45 dark:hover:bg-indigo-500/25"
            }
          >
            <Bookmark
              className="h-3.5 w-3.5"
              fill={isSaved ? "currentColor" : "none"}
            />
            <span>{isSaved ? "Saved" : "Bookmark"}</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <FadeUp className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left Column — 4 Structured Cards */}
        <div className="space-y-5 lg:col-span-8">
          {/* 1. Hero Identity & 2-Column KPI Card */}
          <div className={LEFT_CARD_CLS}>
            <div className="mb-5 flex items-center gap-4">
              <div className="relative h-16 w-16 shrink-0">
                <Avatar className="h-16 w-16 bg-indigo-50 ring-2 ring-indigo-500/80 dark:bg-[#171C36]">
                  <AvatarImage
                    src={influencer.avatarUrl || undefined}
                    alt={influencer.displayName}
                  />
                  <AvatarFallback className="bg-indigo-50 font-heading text-xl font-bold text-indigo-700 dark:bg-[#171C36] dark:text-slate-100">
                    {getInitials(influencer.displayName)}
                  </AvatarFallback>
                </Avatar>
                {influencer.isVerified && (
                  <span
                    title="Verified creator"
                    className="absolute -bottom-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white dark:ring-[#111528]"
                  >
                    <BadgeCheck className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                    {influencer.displayName}
                  </h1>
                  {influencer.isVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      <span>Verified</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                  <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>
                      {formatLocationLabel(
                        influencer?.location?.city,
                        influencer?.location?.state
                      )}
                    </span>
                  </span>

                  <span
                    className={
                      isFastResponder
                        ? "inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                        : "inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300"
                    }
                  >
                    {isFastResponder ? (
                      <Zap className="h-3 w-3 shrink-0" />
                    ) : (
                      <Clock className="h-3 w-3 shrink-0" />
                    )}
                    <span>{responseLabel}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Clean 2-Column Recessed KPI Row */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className={`${RECESSED_BOX_CLS} px-4 py-3.5`}>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Radio className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>Max Reach</span>
                </p>
                <p className="mt-1.5 font-heading text-2xl font-bold leading-tight text-slate-900 tabular-nums dark:text-white">
                  {formatFollowers(influencer.maxFollowers)}
                </p>
              </div>

              <div className={`${RECESSED_BOX_CLS} px-4 py-3.5`}>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <MessageSquare className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>Chat Policy</span>
                </p>
                <p className="mt-2 font-heading text-base font-bold leading-tight text-slate-900 sm:text-lg dark:text-white">
                  {isInstantChat ? "Instant Chat" : "Unlocks on Accept"}
                </p>
              </div>
            </div>
          </div>

          {/* 2. About Creator Card */}
          <div className={LEFT_CARD_CLS}>
            <h2 className="flex items-center gap-2 font-heading text-base font-semibold text-slate-900 dark:text-white">
              <Info className="h-4 w-4 shrink-0 text-slate-400" />
              <span>About Creator</span>
            </h2>
            <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {influencer.bio || "No bio added yet."}
            </p>
          </div>

          {/* 3. Social Platforms Card */}
          {influencer.platforms?.length > 0 && (
            <div className={LEFT_CARD_CLS}>
              <h2 className="font-heading text-base font-semibold text-slate-900 dark:text-white">
                Social Platforms
              </h2>
              <div className="mt-3.5 space-y-2.5">
                {influencer.platforms.map((plat, idx) => {
                  const hasUrl = Boolean(plat.profileUrl);
                  const meta = getPlatformMeta(plat.name);
                  const cleanHandle = plat.handle
                    ? String(plat.handle).replace(/^@+/, "")
                    : "";

                  const rowContent = (
                    <>
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${meta.badgeCls}`}
                        >
                          <PlatformIcon
                            name={plat.name}
                            className={`h-3.5 w-3.5 shrink-0 ${meta.iconCls}`}
                          />
                          <span>{meta.label}</span>
                        </span>
                        {cleanHandle && (
                          <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                            @{cleanHandle}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <span className="font-heading text-base font-bold text-slate-900 tabular-nums dark:text-white">
                          {formatFollowers(plat.followers)}
                        </span>
                        {hasUrl && (
                          <ArrowUpRight className="h-4 w-4 text-slate-400 transition-colors group-hover:text-indigo-500 dark:group-hover:text-white" />
                        )}
                      </div>
                    </>
                  );

                  return hasUrl ? (
                    <a
                      key={`${plat.name}-${idx}`}
                      href={plat.profileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`group flex items-center justify-between gap-4 ${RECESSED_BOX_CLS} px-4 py-3.5 transition-all hover:border-indigo-300 hover:bg-slate-100/80 dark:hover:border-white/20 dark:hover:bg-[#0E1325]`}
                    >
                      {rowContent}
                    </a>
                  ) : (
                    <div
                      key={`${plat.name}-${idx}`}
                      className={`flex items-center justify-between gap-4 ${RECESSED_BOX_CLS} px-4 py-3.5`}
                    >
                      {rowContent}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. Campaign Specifications Card */}
          <div className={LEFT_CARD_CLS}>
            <h2 className="font-heading text-base font-semibold text-slate-900 dark:text-white">
              Campaign Specifications
            </h2>

            <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="space-y-2.5">
                <h3 className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Promotion Modes
                </h3>
                <div className="flex flex-wrap gap-2">
                  {(influencer.promotionModes || []).map((mode) => (
                    <span
                      key={mode}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
                    >
                      {mode === "PHYSICAL_VISIT" ? (
                        <>
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>Physical Visit</span>
                        </>
                      ) : (
                        <>
                          <Monitor className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>Online Only</span>
                        </>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Serviceable Cities
                </h3>
                <div className="flex flex-wrap gap-2">
                  {serviceableList.map((city) => (
                    <span
                      key={city}
                      className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-medium capitalize text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
                    >
                      {city}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {influencer.niches?.length > 0 && (
              <div className="mt-5 space-y-2.5 border-t border-slate-200/80 pt-4 dark:border-white/[0.07]">
                <h3 className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Content Niches
                </h3>
                <div className="flex flex-wrap gap-2">
                  {influencer.niches.map((niche) => (
                    <span
                      key={niche}
                      className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium capitalize text-indigo-700 dark:border-indigo-400/25 dark:bg-indigo-500/15 dark:text-indigo-200"
                    >
                      {niche}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 5. Brand Reviews & Ratings Breakdown */}
          <CreatorReviewsSection influencerId={influencer._id} />
        </div>

        {/* Right Sticky Booking Panel */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 self-start">
          <div className="space-y-5 rounded-2xl border border-indigo-200/90 bg-gradient-to-b from-indigo-50/75 via-white to-white p-5 shadow-lg shadow-indigo-500/10 sm:p-6 dark:border-indigo-400/30 dark:from-[#161B36] dark:via-[#11162E] dark:to-[#0E1226] dark:shadow-[0_16px_44px_-16px_rgba(79,70,229,0.35)]">
            {/* Header Row */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-heading text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  Book This Creator
                </h2>
                {activeCollab && (
                  <span
                    className={
                      isActiveChat
                        ? "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                        : "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300"
                    }
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isActiveChat ? "bg-emerald-500" : "bg-amber-500"
                      }`}
                    />
                    {isActiveChat ? activeStatusLabel : "Pending"}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Start a campaign brief or reach out directly.
              </p>
            </div>

            {/* Primary Action Section */}
            {activeCollab ? (
              isActiveChat ? (
                <div className="space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                    </span>
                    <span>Active collaboration thread</span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        activeCollab.conversationId
                          ? `/messages/${activeCollab.conversationId}`
                          : "/messages"
                      )
                    }
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-400 hover:to-violet-400 active:scale-[0.98]"
                  >
                    <MessageSquare className="h-4 w-4" />
                    <span>Open Active Chat</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <p className="text-center text-xs text-slate-600 dark:text-slate-400">
                    New requests unlock once the creator marks this chat
                    resolved.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-amber-700 dark:text-amber-300">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                    <span>Request pending review</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate("/collaborations")}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-amber-500/30 bg-white/80 text-sm font-semibold text-slate-900 transition hover:bg-amber-50 active:scale-[0.98] dark:bg-white/[0.05] dark:text-white dark:hover:bg-white/[0.09]"
                  >
                    <span>View Request Status</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <p className="text-center text-xs text-slate-600 dark:text-slate-400">
                    Waiting for creator response before a new request can be
                    sent.
                  </p>
                </div>
              )
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setRequestModalOpen(true)}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-400 hover:to-violet-400 active:scale-[0.98]"
                >
                  <Send className="h-4 w-4" />
                  <span>Send Promotion Request</span>
                </button>

                <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-slate-100/80 px-3 py-2.5 text-center text-xs text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>
                    {isInstantChat
                      ? "Instant chat enabled"
                      : "Creator reviews your brief before chat unlocks"}
                  </span>
                </div>
              </div>
            )}

            {/* Direct Contact Section */}
            {hasAnyContact && (
              <div className="space-y-3">
                <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                  <span>Direct Contact</span>
                  <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                </div>

                <div className="flex flex-col gap-2.5">
                  {waUrl && (
                    <button
                      type="button"
                      onClick={() => handleDirectOutreach("WHATSAPP", waUrl)}
                      className="flex h-11 w-full items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/12 px-4 text-sm font-medium text-emerald-700 transition hover:border-emerald-500/50 hover:bg-emerald-500/20 active:scale-[0.99] dark:border-emerald-400/30 dark:bg-emerald-500/[0.14] dark:text-emerald-200 dark:hover:border-emerald-400/50 dark:hover:bg-emerald-500/[0.22]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <MessageCircle className="h-4 w-4 shrink-0" />
                        <span className="truncate">Chat on WhatsApp</span>
                      </span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 opacity-70" />
                    </button>
                  )}

                  {contact.businessEmail && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDirectOutreach(
                          "EMAIL",
                          `mailto:${contact.businessEmail}`
                        )
                      }
                      className="flex h-11 w-full items-center justify-between rounded-xl border border-slate-200 bg-white/90 px-4 text-sm font-medium text-slate-800 transition hover:bg-slate-50 active:scale-[0.99] dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:border-white/20 dark:hover:bg-white/[0.08]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Mail className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-300" />
                        <span className="truncate">Send Email</span>
                      </span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 opacity-60" />
                    </button>
                  )}

                  {contact.phoneNumber && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDirectOutreach(
                          "PHONE",
                          `tel:${contact.phoneNumber}`
                        )
                      }
                      className="flex h-11 w-full items-center justify-between rounded-xl border border-slate-200 bg-white/90 px-4 text-sm font-medium text-slate-800 transition hover:bg-slate-50 active:scale-[0.99] dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:border-white/20 dark:hover:bg-white/[0.08]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Phone className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-300" />
                        <span className="truncate">Call</span>
                      </span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 opacity-60" />
                    </button>
                  )}

                  {contact.instagramDmUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDirectOutreach(
                          "INSTAGRAM_DM",
                          contact.instagramDmUrl
                        )
                      }
                      className="flex h-11 w-full items-center justify-between rounded-xl border border-slate-200 bg-white/90 px-4 text-sm font-medium text-slate-800 transition hover:bg-slate-50 active:scale-[0.99] dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:border-white/20 dark:hover:bg-white/[0.08]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <PlatformIcon
                          name="instagram"
                          className="h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400"
                        />
                        <span className="truncate">Instagram DM</span>
                      </span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 opacity-60" />
                    </button>
                  )}

                  {contact.managerContact && (
                    <button
                      type="button"
                      onClick={() => {
                        outreachService.logClick({
                          influencerId: influencer._id,
                          channel: "MANAGER",
                        });
                        navigator.clipboard?.writeText(contact.managerContact);
                        toast.success(
                          `Manager contact copied: ${contact.managerContact}`
                        );
                      }}
                      className="flex h-11 w-full items-center justify-between rounded-xl border border-slate-200 bg-white/90 px-4 text-sm font-medium text-slate-800 transition hover:bg-slate-50 active:scale-[0.99] dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:border-white/20 dark:hover:bg-white/[0.08]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <UserCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                        <span className="truncate">
                          Manager: {contact.managerContact}
                        </span>
                      </span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 opacity-60" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
      </FadeUp>

      <SendRequestModal
        open={requestModalOpen}
        onOpenChange={setRequestModalOpen}
        influencer={influencer}
      />
    </div>
  );
}
