import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowRight,
  BadgeCheck,
  Clock,
  FileSpreadsheet,
  IndianRupee,
  MousePointerClick,
  ShieldAlert,
  Users,
} from "lucide-react";
import { adminService } from "@/services/admin.service";
import { formatINR, getApiErrorMessage } from "@/utils/formatters";
import { Skeleton } from "@/components/ui/skeleton";
import { FadeUp } from "@/components/common/MotionPrimitives";

export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    adminService
      .getStats()
      .then((statsData) => {
        if (!active) return;
        setStats(statsData);
      })
      .catch((err) => {
        if (!active) return;
        toast.error(getApiErrorMessage(err, "Failed to load admin overview"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const kpis = [
    {
      label: "Total Creators",
      value: stats?.totalInfluencers ?? 0,
      icon: Users,
      tone: "text-primary",
    },
    {
      label: "Verified Creators",
      value: stats?.verifiedInfluencers ?? 0,
      icon: BadgeCheck,
      tone: "text-emerald-500",
    },
    {
      label: "Total Accounts",
      value: stats?.totalUsers ?? 0,
      icon: Users,
      tone: "text-indigo-400",
    },
    {
      label: "Revenue",
      value: stats?.totalRevenueINR > 0 ? formatINR(stats.totalRevenueINR) : "₹0",
      icon: IndianRupee,
      tone: "text-emerald-500",
    },
    {
      label: "Outreach Clicks",
      value: stats?.totalOutreachClicks ?? 0,
      icon: MousePointerClick,
      tone: "text-violet-400",
    },
    {
      label: "Moderation Logs",
      value: stats?.totalModerationLogs ?? 0,
      icon: ShieldAlert,
      tone:
        (stats?.activeTimeoutsCount ?? 0) + (stats?.permanentBansCount ?? 0) > 0
          ? "text-amber-500"
          : "text-muted-foreground",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <FadeUp className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Admin Overview
        </h1>
        <p className="text-sm text-muted-foreground">
          Monitor platform growth, onboard creators, and keep chat safe.
        </p>
      </FadeUp>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {kpis.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="rounded-2xl border border-border bg-card p-5 space-y-2"
              >
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{item.label}</span>
                  <Icon className={`h-4 w-4 ${item.tone}`} />
                </div>
                <p className="font-heading text-3xl font-bold text-foreground tabular-nums">
                  {item.value}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {stats?.pendingEmbeddings > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-600 dark:text-amber-300">
          <Clock className="h-4 w-4 shrink-0" />
          <span>
            {stats.pendingEmbeddings} creator profile(s) are currently queued for
            indexing.
          </span>
        </div>
      )}

      {/* Quick Actions */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Link
          to="/admin/influencers"
          className="group rounded-2xl border border-border bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-primary/40 space-y-2"
        >
          <Users className="h-5 w-5 text-primary" />
          <h2 className="font-heading text-base font-semibold text-foreground">
            Manage Creators
          </h2>
          <p className="text-xs text-muted-foreground">
            Verify, suspend, or add creators directly without payment.
          </p>
          <span className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-primary">
            Open <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        <Link
          to="/admin/import"
          className="group rounded-2xl border border-border bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-primary/40 space-y-2"
        >
          <FileSpreadsheet className="h-5 w-5 text-emerald-500" />
          <h2 className="font-heading text-base font-semibold text-foreground">
            Bulk CSV Import
          </h2>
          <p className="text-xs text-muted-foreground">
            Upload CSV sheets to onboard creators in batches cleanly.
          </p>
          <span className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-primary">
            Open <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>

        <Link
          to="/admin/moderation"
          className="group rounded-2xl border border-border bg-card p-5 transition-all hover:-translate-y-0.5 hover:border-destructive/40 space-y-2"
        >
          <ShieldAlert className="h-5 w-5 text-destructive" />
          <h2 className="font-heading text-base font-semibold text-foreground">
            Moderation Logs
          </h2>
          <p className="text-xs text-muted-foreground">
            View automated moderation blocks, chat timeouts, and permanent ban
            logs.
          </p>
          <span className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-primary">
            Open <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </Link>
      </div>
    </div>
  );
}
