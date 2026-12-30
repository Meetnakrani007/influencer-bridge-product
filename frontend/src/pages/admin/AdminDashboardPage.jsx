import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowRight,
  Calendar,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  Handshake,
  Loader2,
  Pencil,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { adminService } from "@/services/admin.service";
import { formatINR, getApiErrorMessage } from "@/utils/formatters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FadeUp } from "@/components/common/MotionPrimitives";

function getCurrentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(monthKey) {
  const [y, m] = String(monthKey || "").split("-").map(Number);
  if (!y || !m) return monthKey;
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export default function AdminDashboardPage() {
  const [month, setMonth] = useState(getCurrentMonthKey());
  const [overview, setOverview] = useState(null);
  const [globalPrice, setGlobalPrice] = useState(999);
  const [loading, setLoading] = useState(true);

  const [recomputing, setRecomputing] = useState(false);
  const [globalModalOpen, setGlobalModalOpen] = useState(false);
  const [draftGlobalPrice, setDraftGlobalPrice] = useState("999");
  const [savingGlobal, setSavingGlobal] = useState(false);

  const loadOverviewAndStats = useCallback(
    async (targetMonth = month) => {
      try {
        const [ov, gp] = await Promise.all([
          adminService.getDashboardOverview(targetMonth),
          adminService.getGlobalPricing(),
        ]);
        setOverview(ov);
        const price = gp?.defaultInfluencerMonthlyPrice ?? 999;
        setGlobalPrice(price);
        setDraftGlobalPrice(String(price));
      } catch (err) {
        toast.error(getApiErrorMessage(err, "Failed to load admin overview"));
      }
    },
    [month]
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadOverviewAndStats(month).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [month, loadOverviewAndStats]);

  const handleRecomputeLogs = async () => {
    setRecomputing(true);
    try {
      const res = await adminService.recomputeLogs(month);
      toast.success(
        `Recomputed hidden logs for ${res?.recomputedCount || 0} creators.`
      );
      await loadOverviewAndStats(month);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not recompute logs"));
    } finally {
      setRecomputing(false);
    }
  };

  const handleSaveGlobalPrice = async (e) => {
    e.preventDefault();
    setSavingGlobal(true);
    try {
      const res = await adminService.updateGlobalPricing(Number(draftGlobalPrice));
      setGlobalPrice(
        res?.defaultInfluencerMonthlyPrice ?? Number(draftGlobalPrice)
      );
      toast.success("Global base monthly price updated!");
      setGlobalModalOpen(false);
      await loadOverviewAndStats(month);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update global price"));
    } finally {
      setSavingGlobal(false);
    }
  };

  const totalCreators = overview?.creators?.total ?? 0;

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] overflow-x-clip">
      {/* Subtle 3/10 ambient depth (Studio Dark only) */}
      <div className="pointer-events-none fixed inset-0 -z-10 hidden dark:block">
        <div className="absolute left-1/4 -top-16 h-[360px] w-[460px] rounded-full bg-indigo-600/[0.04] blur-[120px]" />
        <div className="absolute right-0 top-24 h-[320px] w-[380px] rounded-full bg-violet-600/[0.035] blur-[120px]" />
      </div>

      <div className="mx-auto max-w-[1400px] space-y-5 px-4 py-5 sm:px-6 sm:py-6">
        {/* Top Header + Controls */}
        <FadeUp className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-[26px] dark:text-white">
              Admin Intelligence Dashboard
            </h1>
            <p className="text-[13px] text-muted-foreground">
              Hidden monthly logs, creator performance, revenue &amp; custom pricing
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="relative inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#111626] dark:text-slate-200 dark:hover:bg-[#161C30]">
              <Calendar className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-300" />
              <span>{formatMonthLabel(month)}</span>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                aria-label="Select month"
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </label>

            <button
              type="button"
              onClick={() => setGlobalModalOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#111626] dark:text-slate-200 dark:hover:border-indigo-400/35"
            >
              <span>Base: {formatINR(globalPrice)}/mo</span>
              <span className="text-slate-400">·</span>
              <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300">
                Edit
                <Pencil className="h-3 w-3" />
              </span>
            </button>

            <button
              type="button"
              onClick={handleRecomputeLogs}
              disabled={recomputing}
              className="inline-flex h-9 items-center gap-2 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 px-4 text-xs font-semibold text-white shadow-[0_4px_14px_rgba(99,102,241,0.28)] transition-all hover:brightness-110 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${recomputing ? "animate-spin" : ""}`}
              />
              <span>Recompute Hidden Logs</span>
            </button>
          </div>
        </FadeUp>

        {/* 4-Column KPI Strip */}
        {loading ? (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[118px] rounded-2xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {/* Creators */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4.5 shadow-2xs dark:border-white/[0.08] dark:bg-[#0F1422]">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>Creators</span>
                <Users className="h-4 w-4 text-slate-400" />
              </div>
              <div className="mt-3">
                <p className="font-heading text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                  {overview?.creators?.active ?? 0} active
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                  {overview?.creators?.expired ?? 0} expired ·{" "}
                  {overview?.creators?.pendingPayment ?? 0} pending
                </p>
              </div>
            </div>

            {/* Subscription Revenue */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4.5 shadow-2xs dark:border-white/[0.08] dark:bg-[#0F1422]">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>Subscription Revenue</span>
                <CreditCard className="h-4 w-4 text-slate-400" />
              </div>
              <div className="mt-3">
                <p className="font-heading text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                  {formatINR(overview?.revenue?.monthlySubscriptionRevenue ?? 0)}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                  All-time {formatINR(overview?.revenue?.allTimeSubscriptionRevenue ?? 0)}
                </p>
              </div>
            </div>

            {/* Marketplace Activity */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-4.5 shadow-2xs dark:border-white/[0.08] dark:bg-[#0F1422]">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>Marketplace Activity</span>
                <Handshake className="h-4 w-4 text-slate-400" />
              </div>
              <div className="mt-3">
                <p className="font-heading text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                  {overview?.totalReviewDealsThisMonth ??
                    overview?.monthlyTotals?.reviewDealsCount ??
                    0}{" "}
                  review deals
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                  {overview?.totalApproachesThisMonth ??
                    overview?.monthlyTotals?.approachesCount ??
                    0}{" "}
                  approaches ·{" "}
                  {overview?.totalReviewsThisMonth ??
                    overview?.monthlyTotals?.reviewsCount ??
                    0}{" "}
                  reviews
                </p>
              </div>
            </div>

            {/* Clickable Price Review Alert Card (3/10 subtle violet tint over solid dark base) */}
            <Link
              to={`/admin/logs?priceReviewOnly=true&month=${encodeURIComponent(month)}`}
              className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-violet-300/80 bg-violet-50/70 p-4.5 shadow-2xs transition-colors hover:border-violet-400 dark:border-violet-500/25 dark:bg-[#131221] dark:hover:border-violet-400/45"
            >
              <div className="pointer-events-none absolute -right-6 -top-6 hidden h-24 w-24 rounded-full bg-violet-500/[0.14] blur-2xl dark:block" />
              <div className="relative flex items-center justify-between text-xs font-medium text-violet-800 dark:text-violet-300/90">
                <span>Price Review</span>
                <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-300" />
              </div>
              <div className="relative mt-3">
                <p className="font-heading text-2xl font-bold text-violet-700 tabular-nums dark:text-violet-300">
                  {overview?.alerts?.priceReviewAlertsCount ?? 0}
                </p>
                <p className="mt-1 flex items-center justify-between text-[11px] font-medium text-violet-700/85 dark:text-violet-200/70">
                  <span>Price Review Suggested</span>
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                </p>
              </div>
            </Link>
          </div>
        )}

        {/* Executive One-Click Link Strip to Dedicated /admin/logs Page */}
        <Link
          to={`/admin/logs?month=${encodeURIComponent(month)}`}
          className="group flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white px-5 py-3.5 shadow-2xs transition-colors hover:border-indigo-400/50 dark:border-white/[0.08] dark:bg-[#0F1422] dark:hover:border-indigo-400/35"
        >
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-indigo-500/20 bg-indigo-500/10 text-indigo-600 dark:border-indigo-400/20 dark:bg-indigo-500/[0.12] dark:text-indigo-300">
              <ClipboardList className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-heading text-sm font-bold text-slate-900 dark:text-white">
                Creator Performance Logs ({month})
              </h2>
              <p className="text-xs text-muted-foreground">
                Inspect all {totalCreators} creators, review-confirmed deals, ratings, success scores &amp; custom pricing overrides.
              </p>
            </div>
          </div>

          <span className="inline-flex h-8.5 items-center gap-1.5 rounded-full border border-indigo-500/25 bg-indigo-500/[0.08] px-3.5 text-xs font-semibold text-indigo-700 transition-colors group-hover:bg-indigo-500/15 dark:border-indigo-400/25 dark:bg-indigo-500/[0.1] dark:text-indigo-200">
            Open Creator Logs
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        {/* Lower 3-Card Admin Operations Row */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          {/* Manage Creators (Subtle Indigo) */}
          <Link
            to="/admin/influencers"
            className="group relative flex min-h-[164px] flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs transition-colors hover:border-indigo-400/50 dark:border-indigo-400/[0.18] dark:bg-[#0F1422] dark:hover:border-indigo-400/40"
          >
            <div className="pointer-events-none absolute -left-8 -top-8 hidden h-28 w-28 rounded-full bg-indigo-500/[0.14] blur-2xl dark:block" />
            <div className="relative flex size-10 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-600 ring-1 ring-indigo-500/20 dark:bg-indigo-500/[0.16] dark:text-indigo-300 dark:ring-indigo-400/25">
              <Users className="h-5 w-5" />
            </div>
            <div className="relative space-y-1.5 pt-6">
              <h3 className="font-heading text-base font-bold leading-snug text-slate-900 dark:text-white">
                Manage Creators
              </h3>
              <p className="text-xs text-muted-foreground">
                Add, verify, edit profiles, or update creator subscription status.
              </p>
              <span className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                Open
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </Link>

          {/* Bulk CSV Import (Subtle Emerald) */}
          <Link
            to="/admin/import"
            className="group relative flex min-h-[164px] flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs transition-colors hover:border-emerald-400/50 dark:border-emerald-400/[0.18] dark:bg-[#0F1422] dark:hover:border-emerald-400/40"
          >
            <div className="pointer-events-none absolute -left-8 -top-8 hidden h-28 w-28 rounded-full bg-emerald-500/[0.13] blur-2xl dark:block" />
            <div className="relative flex size-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 ring-1 ring-emerald-500/20 dark:bg-emerald-500/[0.16] dark:text-emerald-300 dark:ring-emerald-400/25">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div className="relative space-y-1.5 pt-6">
              <h3 className="font-heading text-base font-bold leading-snug text-slate-900 dark:text-white">
                Bulk CSV Import
              </h3>
              <p className="text-xs text-muted-foreground">
                Onboard multiple creators at once with automatic indexing.
              </p>
              <span className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                Open
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </Link>

          {/* Moderation Logs (Subtle Rose) */}
          <Link
            to="/admin/moderation"
            className="group relative flex min-h-[164px] flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs transition-colors hover:border-rose-400/50 dark:border-rose-400/[0.18] dark:bg-[#0F1422] dark:hover:border-rose-400/40"
          >
            <div className="pointer-events-none absolute -left-8 -top-8 hidden h-28 w-28 rounded-full bg-rose-500/[0.13] blur-2xl dark:block" />
            <div className="relative flex size-10 items-center justify-center rounded-xl bg-rose-500/12 text-rose-600 ring-1 ring-rose-500/20 dark:bg-rose-500/[0.16] dark:text-rose-300 dark:ring-rose-400/25">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div className="relative space-y-1.5 pt-6">
              <h3 className="font-heading text-base font-bold leading-snug text-slate-900 dark:text-white">
                Moderation Logs
              </h3>
              <p className="text-xs text-muted-foreground">
                View automated chat blocks, timeouts, and permanent ban logs.
              </p>
              <span className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-rose-600 dark:text-rose-300">
                Open
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </Link>
        </div>
      </div>

      {/* Global Price Modal */}
      <Dialog open={globalModalOpen} onOpenChange={setGlobalModalOpen}>
        <DialogContent className="border-slate-200 bg-white sm:max-w-sm dark:border-white/15 dark:bg-[#111524]">
          <DialogHeader>
            <DialogTitle>Edit Global Base Monthly Price</DialogTitle>
            <DialogDescription>
              Applies to all creators who do not have a custom next-cycle price.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveGlobalPrice} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Base Monthly Price (₹) *</Label>
              <Input
                type="number"
                min={1}
                value={draftGlobalPrice}
                onChange={(e) => setDraftGlobalPrice(e.target.value)}
                required
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setGlobalModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={savingGlobal}>
                {savingGlobal && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Base Price
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
