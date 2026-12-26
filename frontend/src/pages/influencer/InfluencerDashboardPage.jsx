import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  BadgeCheck,
  Clock,
  ExternalLink,
  Inbox,
  Mail,
  MessageCircle,
  Phone,
  UserCog,
  Users,
  Zap,
} from "lucide-react";
import { influencerService } from "@/services/influencer.service";
import { collaborationService } from "@/services/collaboration.service";
import { COLLAB_STATUS_META } from "@/constants/enums";
import {
  formatFollowers,
  formatINR,
  formatRelativeTime,
  getApiErrorMessage,
} from "@/utils/formatters";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FadeUp } from "@/components/common/MotionPrimitives";

export default function InfluencerDashboardPage() {
  const [profile, setProfile] = useState(null);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      influencerService.getMe(),
      collaborationService.listIncomingRequests({ page: 1, limit: 50 }),
    ])
      .then(([meData, reqData]) => {
        if (!active) return;
        setProfile(meData?.profile || null);
        setRequests(reqData?.items || []);
      })
      .catch((err) => {
        if (!active) return;
        toast.error(getApiErrorMessage(err, "Failed to load creator dashboard"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  const pendingCount = requests.filter((r) =>
    ["REQUESTED", "VIEWED"].includes(r.status)
  ).length;
  const activeCount = requests.filter((r) =>
    ["IN_DISCUSSION", "ACCEPTED"].includes(r.status)
  ).length;
  const recent = requests.slice(0, 5);
  const contact = profile?.contact || {};
  const enabledChannels = [
    { label: "WhatsApp", active: Boolean(contact.whatsappNumber), icon: MessageCircle },
    { label: "Call", active: Boolean(contact.phoneNumber), icon: Phone },
    { label: "Email", active: Boolean(contact.businessEmail), icon: Mail },
    { label: "Instagram DM", active: Boolean(contact.instagramDmUrl), icon: ExternalLink },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      {/* Creator Welcome Banner */}
      <FadeUp className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-6">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
              {profile?.displayName || "Creator Studio"}
            </h1>
            {profile?.isVerified && (
              <Badge variant="success">
                <BadgeCheck className="h-3 w-3" />
                Verified
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Manage incoming promotion briefs, chat mode, and direct reachout channels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {profile?._id && (
            <Link
              to={`/creators/${profile._id}`}
              className={buttonVariants({ variant: "outline", size: "default" })}
            >
              View Public Profile
              <ExternalLink className="h-4 w-4" />
            </Link>
          )}
          <Link
            to="/influencer/profile"
            className={buttonVariants({ variant: "primary", size: "default" })}
          >
            <UserCog className="h-4 w-4" />
            Edit Profile
          </Link>
        </div>
      </FadeUp>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Pending Requests</span>
            <Inbox className="h-4 w-4 text-primary" />
          </div>
          <p className="font-heading text-3xl font-bold text-foreground tabular-nums">
            {pendingCount}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Active Deals</span>
            <Zap className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="font-heading text-3xl font-bold text-foreground tabular-nums">
            {activeCount}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Response Speed</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <p className="font-heading text-sm font-semibold text-foreground pt-1.5">
            {profile?.responseStats?.typicalResponseLabel || "New on platform"}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Reach / Starting</span>
            <Users className="h-4 w-4 text-violet-400" />
          </div>
          <p className="font-heading text-xl font-bold text-foreground tabular-nums pt-0.5">
            {formatFollowers(profile?.maxFollowers)} •{" "}
            {formatINR(profile?.startingPriceINR)}
          </p>
        </div>
      </div>

      {/* Bottom 2-Column Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Recent Incoming Requests */}
        <div className="rounded-2xl border border-border bg-card p-5 space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-lg font-semibold text-foreground">
              Recent Incoming Requests
            </h2>
            <Link
              to="/influencer/requests"
              className="text-xs font-semibold text-primary hover:underline"
            >
              View All →
            </Link>
          </div>

          {recent.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-inset p-8 text-center text-xs text-muted-foreground">
              No collaboration requests yet. Make sure your profile and pricing are
              up to date.
            </div>
          ) : (
            <div className="divide-y divide-border/70">
              {recent.map((req) => {
                const statusMeta = COLLAB_STATUS_META[req.status] || {
                  label: req.status,
                  variant: "secondary",
                };
                return (
                  <div
                    key={req._id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {req.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        From {req.userId?.name || "Business User"} •{" "}
                        {req.budgetINR ? formatINR(req.budgetINR) : "Budget TBD"} •{" "}
                        {formatRelativeTime(req.createdAt)}
                      </p>
                    </div>
                    <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Reachout Channels Status */}
        <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
          <h2 className="font-heading text-lg font-semibold text-foreground">
            Direct Reachout Channels
          </h2>
          <div className="space-y-2.5">
            {enabledChannels.map((ch) => {
              const Icon = ch.icon;
              return (
                <div
                  key={ch.label}
                  className="flex items-center justify-between rounded-xl border border-border bg-inset px-3.5 py-2.5 text-xs"
                >
                  <span className="flex items-center gap-2 font-medium text-foreground">
                    <Icon className="h-4 w-4 text-primary" />
                    {ch.label}
                  </span>
                  <Badge variant={ch.active ? "success" : "secondary"}>
                    {ch.active ? "Active" : "Hidden"}
                  </Badge>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Chat Unlock Mode:{" "}
            <span className="font-semibold text-foreground">
              {profile?.chatSettings?.mode === "INSTANT"
                ? "Instant Chat"
                : "Unlocks after I accept"}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
