import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  BadgeCheck,
  Briefcase,
  Calendar,
  CreditCard,
  Inbox,
  Loader2,
  Lock,
  MessageSquare,
  NotebookPen,
  Pencil,
  Plus,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import { insightsService } from "@/services/insights.service";
import { reviewService } from "@/services/review.service";
import { subscriptionService } from "@/services/subscription.service";
import { formatINR, formatRelativeTime, getApiErrorMessage } from "@/utils/formatters";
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

function getTodayDate() {
  return new Date().toISOString().slice(0, 10);
}

function formatShortMonth(monthKey) {
  const [y, m] = String(monthKey || "").split("-").map(Number);
  if (!y || !m) return monthKey;
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", {
    month: "short",
  });
}

function formatDateLabel(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const EMPTY_NOTE_FORM = {
  brandOrClientName: "",
  notes: "",
  dealAmount: "",
  completedAt: getTodayDate(),
};

export default function InsightsPage() {
  const [month, setMonth] = useState(getCurrentMonthKey());
  const [summary, setSummary] = useState(null);
  const [entries, setEntries] = useState([]);
  const [subStatus, setSubStatus] = useState(null);
  const [reviewsData, setReviewsData] = useState({
    items: [],
    ratingStats: { average: 0, count: 0 },
  });
  const [loading, setLoading] = useState(true);

  // Add / Edit modal state
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [formState, setFormState] = useState({ ...EMPTY_NOTE_FORM });
  const [savingNote, setSavingNote] = useState(false);

  // Delete confirmation dialog state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(
    async (targetMonth = month) => {
      setLoading(true);
      try {
        const [sumData, listData, subData] = await Promise.all([
          insightsService.getSummary(targetMonth),
          insightsService.listDeals({ month: targetMonth, page: 1, limit: 50 }),
          subscriptionService.getStatus().catch(() => null),
        ]);
        setSummary(sumData);
        setEntries(listData?.items || []);
        setSubStatus(subData);

        const myInfluencerId = sumData?.influencerId || subData?.influencerId;
        if (myInfluencerId) {
          const revRes = await reviewService
            .getInfluencerReviews(myInfluencerId, { page: 1, limit: 20 })
            .catch(() => null);
          if (revRes) {
            setReviewsData({
              items: revRes.items || revRes.reviews || [],
              ratingStats: revRes.ratingStats || {
                average: sumData?.allTime?.avgRating || 0,
                count: sumData?.allTime?.totalReviews || 0,
              },
            });
          }
        }
      } catch (err) {
        toast.error(getApiErrorMessage(err, "Failed to load creator insights"));
      } finally {
        setLoading(false);
      }
    },
    [month]
  );

  useEffect(() => {
    loadData(month);
  }, [month, loadData]);

  const openAddModal = () => {
    setEditingEntry(null);
    setFormState({
      brandOrClientName: "",
      notes: "",
      dealAmount: "",
      completedAt: getTodayDate(),
    });
    setNoteModalOpen(true);
  };

  const openEditModal = (entry) => {
    setEditingEntry(entry);
    setFormState({
      brandOrClientName: entry.brandOrClientName || "",
      notes: entry.notes || "",
      dealAmount:
        entry.dealAmount === 0 || entry.dealAmount === null || entry.dealAmount === undefined
          ? ""
          : String(entry.dealAmount),
      completedAt: entry.completedAt
        ? new Date(entry.completedAt).toISOString().slice(0, 10)
        : getTodayDate(),
    });
    setNoteModalOpen(true);
  };

  const handleSaveNote = async (e) => {
    e.preventDefault();
    if (!formState.brandOrClientName.trim()) {
      toast.error("Please enter a brand or deal title.");
      return;
    }

    const payload = {
      brandOrClientName: formState.brandOrClientName.trim(),
      notes: formState.notes.trim(),
      dealAmount:
        formState.dealAmount === "" ? 0 : Math.max(0, Number(formState.dealAmount)),
      completedAt: formState.completedAt || getTodayDate(),
    };

    setSavingNote(true);
    try {
      if (editingEntry) {
        await insightsService.updateDeal(editingEntry._id, payload);
        toast.success("Deal note updated.");
      } else {
        await insightsService.createDeal(payload);
        toast.success("Saved to My Deal Notes.");
      }
      setNoteModalOpen(false);
      setEditingEntry(null);
      await loadData(month);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not save deal note"));
    } finally {
      setSavingNote(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await insightsService.deleteDeal(deleteTarget._id);
      toast.success("Deal note deleted.");
      setDeleteTarget(null);
      await loadData(month);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not delete deal note"));
    } finally {
      setDeleting(false);
    }
  };

  const trend = summary?.monthlyTrend || [];
  const maxTrendVal = Math.max(
    1,
    ...trend.flatMap((t) => [
      t.approachesCount || 0,
      t.notesCount ?? t.dealsDoneCount ?? 0,
    ])
  );

  const recentApproaches = summary?.recentApproaches || [];
  const reviewItems = reviewsData.items || [];
  const totalReviews =
    reviewsData.ratingStats?.count ?? summary?.allTime?.totalReviews ?? 0;
  const avgRating =
    reviewsData.ratingStats?.average ?? summary?.allTime?.avgRating ?? 0;

  const starDistribution = useMemo(() => {
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of reviewItems) {
      const star = Math.round(Number(r.rating || 0));
      if (counts[star] !== undefined) counts[star] += 1;
    }
    const denom = Math.max(1, reviewItems.length);
    return [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: counts[stars],
      pct: Math.round((counts[stars] / denom) * 100),
    }));
  }, [reviewItems]);

  const nextPayable = Number(subStatus?.nextPayableAmount ?? 999);
  const daysRemaining = Number(subStatus?.daysRemaining ?? 0);
  const expiryLabel = formatDateLabel(subStatus?.subscriptionExpiresAt);
  const isActivePlan = subStatus?.subscriptionStatus === "active";

  return (
    <div className="relative min-h-full">
      {/* Subtle Ambient Indigo-Violet Backdrop Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-14 -z-10 h-80 bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(99,102,241,0.12),transparent_70%)] dark:bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(99,102,241,0.14),transparent_70%)]"
      />

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Header Row */}
        <FadeUp className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              Creator Insights
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Track your inbound brand approaches, public ratings, and private deal notes
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex h-9 items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-3 shadow-2xs dark:border-white/10 dark:bg-white/[0.04]">
              <Calendar className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />
              <input
                id="insights-month"
                type="month"
                aria-label="Select month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="bg-transparent text-xs font-medium text-slate-800 outline-none tabular-nums dark:text-slate-100"
              />
            </div>

            <Link
              to="/subscription/activate"
              className="inline-flex h-9 items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:border-emerald-400/30 dark:bg-emerald-500/12 dark:text-emerald-300"
            >
              <BadgeCheck className="h-3.5 w-3.5" />
              <span className="tabular-nums">
                {isActivePlan
                  ? `Active · ${daysRemaining} days left`
                  : "Manage Subscription"}
              </span>
            </Link>
          </div>
        </FadeUp>

        {/* 4-Column Frosted Glass KPI Strip */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-white/90 p-5 shadow-2xs dark:border-white/[0.08] dark:bg-[#0F1422]/90">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Inbound Approaches</span>
                <Users className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
              </div>
              <p className="font-heading text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
                {summary?.currentMonth?.approachesCount ?? 0}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                All-time: {summary?.allTime?.approachesCount ?? 0} brand inquiries
              </p>
            </div>

            <div className="space-y-2 rounded-2xl border border-slate-200 bg-white/90 p-5 shadow-2xs dark:border-white/[0.08] dark:bg-[#0F1422]/90">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>My Deal Notes</span>
                <NotebookPen className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />
              </div>
              <p className="font-heading text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
                {summary?.currentMonth?.notesCount ??
                  summary?.currentMonth?.dealsDoneCount ??
                  0}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Private personal log
              </p>
            </div>

            <div className="space-y-2 rounded-2xl border border-slate-200 bg-white/90 p-5 shadow-2xs dark:border-white/[0.08] dark:bg-[#0F1422]/90">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Public Rating</span>
                <Star className="h-4 w-4 text-amber-500 dark:text-amber-400" />
              </div>
              <p className="font-heading text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
                {avgRating > 0 ? `${Number(avgRating).toFixed(1)} ★` : "New"}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                {totalReviews} verified brand review{totalReviews === 1 ? "" : "s"}
              </p>
            </div>

            <Link
              to="/subscription/activate"
              className={`block space-y-2 rounded-2xl border p-5 shadow-2xs transition-colors ${
                subStatus?.wasCustomPrice
                  ? "border-violet-400/35 bg-violet-50/60 hover:border-violet-400/55 dark:border-violet-400/30 dark:bg-violet-500/[0.08] dark:hover:border-violet-400/50"
                  : "border-slate-200 bg-white/90 hover:border-indigo-400/40 dark:border-white/[0.08] dark:bg-[#0F1422]/90 dark:hover:border-indigo-400/35"
              }`}
            >
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Next Renewal</span>
                <CreditCard className="h-4 w-4 text-violet-500 dark:text-violet-400" />
              </div>
              <div className="flex items-baseline gap-2">
                <p className="font-heading text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
                  {formatINR(nextPayable)}
                </p>
                {subStatus?.wasCustomPrice && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/35 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                    <Sparkles className="h-2.5 w-2.5" />
                    Custom
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                {subStatus?.subscriptionExpiresAt
                  ? `Expires ${expiryLabel}`
                  : "30-day verified listing"}
              </p>
            </Link>
          </div>
        )}

        {/* 6-Month Activity Trend + Recent Brand Approaches */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white/90 p-5 shadow-2xs sm:p-6 lg:col-span-7 dark:border-white/[0.08] dark:bg-[#0F1422]/90">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
                <h2 className="font-heading text-base font-semibold text-slate-900 sm:text-lg dark:text-white">
                  6-Month Activity Trend
                </h2>
              </div>
              <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" />
                  Approaches
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                  Deal Notes
                </span>
              </div>
            </div>

            <div className="grid h-44 grid-cols-6 items-end gap-3 pt-2">
              {trend.map((pt) => {
                const noteCount = pt.notesCount ?? pt.dealsDoneCount ?? 0;
                const appCount = pt.approachesCount || 0;
                const appPct = Math.round((appCount / maxTrendVal) * 100);
                const notePct = Math.round((noteCount / maxTrendVal) * 100);
                return (
                  <div
                    key={pt.monthKey}
                    className="flex h-full flex-col items-center justify-end gap-2"
                  >
                    <div className="flex h-32 w-full items-end justify-center gap-1.5">
                      <div
                        title={`${pt.monthKey}: ${appCount} approaches`}
                        className="w-3.5 rounded-t-md bg-gradient-to-t from-indigo-600 to-indigo-400 transition-all sm:w-4"
                        style={{
                          height: `${Math.max(appCount > 0 ? 12 : 4, appPct)}%`,
                        }}
                      />
                      <div
                        title={`${pt.monthKey}: ${noteCount} private notes`}
                        className="w-3.5 rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-400 transition-all sm:w-4"
                        style={{
                          height: `${Math.max(noteCount > 0 ? 12 : 4, notePct)}%`,
                        }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                      {formatShortMonth(pt.monthKey)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white/90 p-5 shadow-2xs sm:p-6 lg:col-span-5 dark:border-white/[0.08] dark:bg-[#0F1422]/90">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Inbox className="h-4 w-4 text-violet-500 dark:text-violet-400" />
                <h2 className="font-heading text-base font-semibold text-slate-900 sm:text-lg dark:text-white">
                  Recent Approaches
                </h2>
              </div>
              <Link
                to="/influencer/requests"
                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                View all
              </Link>
            </div>

            {recentApproaches.length === 0 ? (
              <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 text-center dark:border-white/10">
                <Inbox className="mb-2 h-5 w-5 text-slate-400" />
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  No inbound approaches yet
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Campaign briefs and chat requests from brands appear here.
                </p>
              </div>
            ) : (
              <div className="max-h-48 space-y-2.5 overflow-y-auto pr-1">
                {recentApproaches.map((item) => {
                  const isChat = item.source === "Chat Request";
                  return (
                    <div
                      key={item._id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-white/[0.07] dark:bg-[#0A0E18]"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                          {item.brandName}
                        </p>
                        {item.campaignTitle && (
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {item.campaignTitle}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 text-right space-y-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            isChat
                              ? "border-indigo-500/30 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300"
                              : "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                          }`}
                        >
                          {isChat ? (
                            <MessageSquare className="h-2.5 w-2.5" />
                          ) : (
                            <Briefcase className="h-2.5 w-2.5" />
                          )}
                          {item.source}
                        </span>
                        <p className="text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                          {formatRelativeTime(item.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Private "My Deal Notes" Section (Decoupled from Admin) */}
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white/90 p-5 shadow-2xs sm:p-6 dark:border-white/[0.08] dark:bg-[#0F1422]/90">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <h2 className="flex items-center gap-2 font-heading text-lg font-semibold text-slate-900 dark:text-white">
                <Lock className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
                My Deal Notes
              </h2>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Private notepad — manually save deals you&apos;ve done or notes
                for your own reference. Only visible to you.
              </p>
            </div>

            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 text-xs font-semibold text-white shadow-md shadow-indigo-500/20 transition-[transform,filter] duration-150 hover:-translate-y-0.5 hover:brightness-110"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Deal Note
            </button>
          </div>

          {entries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-10 text-center dark:border-white/10">
              <NotebookPen className="mx-auto mb-2 h-6 w-6 text-slate-400" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                No personal deal notes saved for {month} yet.
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Click &ldquo;Add Deal Note&rdquo; to keep a private record of
                brands, deliverables, or amounts.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {entries.map((entry) => (
                <div
                  key={entry._id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-white/[0.07] dark:bg-[#0A0E18]"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {entry.brandOrClientName}
                      </p>
                      {Number(entry.dealAmount) > 0 && (
                        <span className="shrink-0 text-xs font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                          {formatINR(entry.dealAmount)}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {formatDateLabel(entry.completedAt)}
                    </p>
                    {entry.notes && (
                      <p className="pt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {entry.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-slate-200/70 pt-3 dark:border-white/[0.06]">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => openEditModal(entry)}
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => setDeleteTarget(entry)}
                      className="text-rose-600 hover:border-rose-400/50 hover:bg-rose-500/10 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Public Reviews Received Card */}
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white/90 p-5 shadow-2xs sm:p-6 dark:border-white/[0.08] dark:bg-[#0F1422]/90">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <h2 className="flex items-center gap-2 font-heading text-lg font-semibold text-slate-900 dark:text-white">
                <Star className="h-4 w-4 text-amber-500 dark:text-amber-400" />
                Public Reviews Received
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Read-only verified ratings submitted by brands who collaborated with or approached you.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/12 px-3 py-1 text-xs font-semibold text-amber-700 tabular-nums dark:text-amber-300">
              <Star className="h-3 w-3 fill-current" />
              {avgRating > 0
                ? `${Number(avgRating).toFixed(2)} (${totalReviews})`
                : "No ratings yet"}
            </span>
          </div>

          {reviewItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
              No published brand reviews yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* 1–5 Star Distribution Bars */}
              <div className="space-y-2.5 lg:col-span-4">
                {starDistribution.map((row) => (
                  <div
                    key={row.stars}
                    className="flex items-center gap-2.5 text-xs"
                  >
                    <span className="w-8 shrink-0 font-medium text-slate-600 tabular-nums dark:text-slate-300">
                      {row.stars} ★
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/[0.08]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 transition-all"
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                    <span className="w-6 shrink-0 text-right text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {row.count}
                    </span>
                  </div>
                ))}
              </div>

              {/* Published Review Cards */}
              <div className="space-y-3 lg:col-span-8">
                {reviewItems.slice(0, 6).map((rev) => (
                  <div
                    key={rev._id}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-white/[0.07] dark:bg-[#0A0E18]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {rev.reviewerId?.name || rev.reviewerName || "Verified Brand"}
                        </span>
                        <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-500/30 bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-700 tabular-nums dark:text-amber-300">
                          {Number(rev.rating || 0).toFixed(1)} ★
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        {formatDateLabel(rev.createdAt)}
                      </span>
                    </div>
                    {rev.comment && (
                      <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {rev.comment}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Add / Edit Deal Note Modal */}
      <Dialog
        open={noteModalOpen}
        onOpenChange={(o) => {
          if (!o && !savingNote) {
            setNoteModalOpen(false);
            setEditingEntry(null);
          }
        }}
      >
        <DialogContent className="border-slate-200 bg-white sm:max-w-md dark:border-white/15 dark:bg-[#111524]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-indigo-400" />
              {editingEntry ? "Edit Deal Note" : "Add Private Deal Note"}
            </DialogTitle>
            <DialogDescription>
              Saved strictly for your personal reference. Only visible to you.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveNote} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="note-brand" className="text-xs">
                Brand / Deal Title <span className="text-red-500">*</span>
              </Label>
              <Input
                id="note-brand"
                value={formState.brandOrClientName}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, brandOrClientName: e.target.value }))
                }
                placeholder="e.g., Aura Skincare Reel"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="note-details" className="text-xs">
                Notes / Details
              </Label>
              <textarea
                id="note-details"
                rows={3}
                value={formState.notes}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, notes: e.target.value }))
                }
                placeholder="Deliverables, reminders, campaign details..."
                className="flex w-full rounded-xl border border-input bg-inset px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="note-amount" className="text-xs">
                  Amount (₹){" "}
                  <span className="text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="note-amount"
                  type="number"
                  min={0}
                  value={formState.dealAmount}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, dealAmount: e.target.value }))
                  }
                  placeholder="0"
                  className="tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="note-date" className="text-xs">
                  Date{" "}
                  <span className="text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="note-date"
                  type="date"
                  value={formState.completedAt}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, completedAt: e.target.value }))
                  }
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={savingNote}
                onClick={() => {
                  setNoteModalOpen(false);
                  setEditingEntry(null);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={savingNote}>
                {savingNote && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingEntry ? "Save Changes" : "Save Note"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && !deleting && setDeleteTarget(null)}
      >
        <DialogContent className="border-slate-200 bg-white sm:max-w-sm dark:border-white/15 dark:bg-[#111524]">
          <DialogHeader>
            <DialogTitle>Delete Deal Note?</DialogTitle>
            <DialogDescription>
              This will permanently remove{" "}
              <strong className="text-foreground">
                {deleteTarget?.brandOrClientName}
              </strong>{" "}
              from your private notepad.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={handleConfirmDelete}
            >
              {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete Note
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
