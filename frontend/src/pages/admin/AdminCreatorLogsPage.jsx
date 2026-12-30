import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  BadgeCheck,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
} from "lucide-react";
import { adminService } from "@/services/admin.service";
import {
  formatINR,
  getApiErrorMessage,
  getInitials,
} from "@/utils/formatters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FadeUp } from "@/components/common/MotionPrimitives";

const STATUS_LABELS = {
  ALL: "All Status",
  active: "Active",
  expired: "Expired",
  pending_payment: "Pending",
};

const SORT_LABELS = {
  successScore: "Sort: Success Score",
  effectiveDeals: "Sort: Review Deals",
  reviewsCount: "Sort: Reviews Count",
  approachesCount: "Sort: Approaches",
  avgRating: "Sort: Avg Rating",
};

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

function StatusPill({ status }) {
  const s = String(status || "pending_payment").toLowerCase();
  if (s === "active") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-medium text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/12 dark:text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
        active
      </span>
    );
  }
  if (s === "expired") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10.5px] font-medium text-rose-700 dark:border-rose-400/30 dark:bg-rose-500/12 dark:text-rose-300">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500 dark:bg-rose-400" />
        expired
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10.5px] font-medium text-amber-700 dark:border-amber-400/30 dark:bg-amber-500/12 dark:text-amber-300">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500 dark:bg-amber-400" />
      pending
    </span>
  );
}

function scoreBarGradient(score) {
  if (score >= 70) return "bg-gradient-to-r from-emerald-400 to-indigo-400";
  if (score >= 40) return "bg-gradient-to-r from-amber-400 to-orange-400";
  return "bg-gradient-to-r from-rose-500 to-red-400";
}

export default function AdminCreatorLogsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Single source of truth derived directly from URL params (zero stale toggle drift)
  const rawMonth = searchParams.get("month") || "";
  const month = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : getCurrentMonthKey();
  const priceReviewOnly = searchParams.get("priceReviewOnly") === "true";
  const activeQuickFilter = priceReviewOnly ? "price" : "all";

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("successScore");
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(6);

  const [globalPrice, setGlobalPrice] = useState(999);
  const [creators, setCreators] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 6,
    totalItems: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);

  // Modals & action states
  const [recomputing, setRecomputing] = useState(false);
  const [globalModalOpen, setGlobalModalOpen] = useState(false);
  const [draftGlobalPrice, setDraftGlobalPrice] = useState("999");
  const [savingGlobal, setSavingGlobal] = useState(false);

  const [drilldownOpen, setDrilldownOpen] = useState(false);
  const [drilldownLoading, setDrilldownLoading] = useState(false);
  const [drilldownData, setDrilldownData] = useState(null);

  const [priceTarget, setPriceTarget] = useState(null);
  const [customAmount, setCustomAmount] = useState("");
  const [customReason, setCustomReason] = useState("");
  const [resetAfterPayment, setResetAfterPayment] = useState(false);
  const [savingCustom, setSavingCustom] = useState(false);

  const updateUrlParams = useCallback(
    ({ month: nextMonth, filter: nextFilter }) => {
      const params = new URLSearchParams();
      if (nextMonth) params.set("month", nextMonth);
      if (nextFilter === "price") params.set("priceReviewOnly", "true");
      setSearchParams(params, { replace: true });
    },
    [setSearchParams]
  );

  const loadGlobalPricing = useCallback(async () => {
    try {
      const gp = await adminService.getGlobalPricing();
      const price = gp?.defaultInfluencerMonthlyPrice ?? 999;
      setGlobalPrice(price);
      setDraftGlobalPrice(String(price));
    } catch {
      // Keep previous fallback
    }
  }, []);

  const loadCreators = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminService.getDashboardCreators({
        month,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        priceReviewOnly: priceReviewOnly ? "true" : undefined,
        search: appliedSearch.trim() || undefined,
        sortBy,
        page,
        limit,
      });
      setCreators(data?.items || []);
      setPagination(
        data?.pagination || {
          page,
          limit,
          totalItems: (data?.items || []).length,
          totalPages: 1,
        }
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load creator logs"));
    } finally {
      setLoading(false);
    }
  }, [
    month,
    statusFilter,
    priceReviewOnly,
    appliedSearch,
    sortBy,
    page,
    limit,
  ]);

  useEffect(() => {
    loadGlobalPricing();
  }, [loadGlobalPricing]);

  useEffect(() => {
    loadCreators();
  }, [loadCreators]);

  const handleMonthChange = (nextMonth) => {
    setPage(1);
    updateUrlParams({ month: nextMonth, filter: activeQuickFilter });
  };

  // Mutually exclusive single-click switching between All / Price Review
  const selectQuickFilter = (target) => {
    const nextFilter =
      target === "all" ? "all" : activeQuickFilter === target ? "all" : target;
    setPage(1);
    updateUrlParams({ month, filter: nextFilter });
  };

  const clearAllFilters = () => {
    setSearch("");
    setAppliedSearch("");
    setStatusFilter("ALL");
    setSortBy("successScore");
    setPage(1);
    updateUrlParams({ month, filter: "all" });
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(search);
  };

  const handleRecomputeLogs = async () => {
    setRecomputing(true);
    try {
      const res = await adminService.recomputeLogs(month);
      toast.success(
        `Recomputed hidden logs for ${res?.recomputedCount || 0} creators.`
      );
      await loadCreators();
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
      setGlobalPrice(res?.defaultInfluencerMonthlyPrice ?? Number(draftGlobalPrice));
      toast.success("Global base monthly price updated!");
      setGlobalModalOpen(false);
      await loadCreators();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update global price"));
    } finally {
      setSavingGlobal(false);
    }
  };

  const openDrilldown = async (creator) => {
    setDrilldownOpen(true);
    setDrilldownLoading(true);
    setDrilldownData(null);
    try {
      const data = await adminService.getInfluencerLogs(creator._id);
      setDrilldownData(data);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load hidden logs"));
    } finally {
      setDrilldownLoading(false);
    }
  };

  const openCustomPriceModal = (creator) => {
    setPriceTarget(creator);
    setCustomAmount(
      creator?.customPricing?.nextCycleAmount
        ? String(creator.customPricing.nextCycleAmount)
        : ""
    );
    setCustomReason(creator?.customPricing?.reason || "");
    setResetAfterPayment(Boolean(creator?.customPricing?.resetAfterPayment));
  };

  const handleSaveCustomPrice = async (e) => {
    e.preventDefault();
    if (!priceTarget) return;
    setSavingCustom(true);
    try {
      const parsedAmount =
        customAmount.trim() === "" ? null : Number(customAmount);
      await adminService.updateCustomPrice(priceTarget._id, {
        nextCycleAmount: parsedAmount,
        reason: customReason.trim(),
        resetAfterPayment,
      });
      toast.success(
        parsedAmount === null
          ? "Reverted creator to default base price."
          : `Custom price ${formatINR(parsedAmount)} saved & creator notified.`
      );
      setPriceTarget(null);
      await loadCreators();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to save custom price"));
    } finally {
      setSavingCustom(false);
    }
  };

  const hasActiveFilters =
    activeQuickFilter !== "all" ||
    statusFilter !== "ALL" ||
    Boolean(appliedSearch.trim());

  const totalItems = pagination.totalItems || 0;
  const totalPages = Math.max(1, pagination.totalPages || 1);
  const startIdx = totalItems === 0 ? 0 : (page - 1) * limit + 1;
  const endIdx = Math.min(totalItems, page * limit);

  const pageNumbers = [];
  for (let p = 1; p <= totalPages; p += 1) {
    if (p === 1 || p === totalPages || (p >= page - 1 && p <= page + 1)) {
      pageNumbers.push(p);
    }
  }

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] overflow-x-clip">
      {/* Subtle 3/10 ambient depth (Studio Dark only) */}
      <div className="pointer-events-none fixed inset-0 -z-10 hidden dark:block">
        <div className="absolute left-1/4 -top-12 h-[340px] w-[420px] rounded-full bg-indigo-600/[0.04] blur-[120px]" />
      </div>

      {/* Compact padding so all 7 columns + 6 rows + pagination fit cleanly at 100% browser zoom */}
      <div className="mx-auto max-w-[1440px] space-y-4 px-3 py-4 sm:px-5 sm:py-5">
        {/* Compact Single-Row Header */}
        <FadeUp className="flex flex-wrap items-end justify-between gap-3 lg:flex-nowrap">
          <div className="min-w-0 space-y-0.5">
            <Link
              to="/admin"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-3 w-3" />
              Back to Admin Dashboard
            </Link>
            <h1 className="font-heading text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
              Creator Performance Logs
            </h1>
            <p className="truncate text-xs text-muted-foreground">
              Hidden monthly logs, review-based deal tracking, success scores &amp; custom creator pricing.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-nowrap">
            <label className="relative inline-flex h-8.5 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 text-[11.5px] font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#111626] dark:text-slate-200 dark:hover:bg-[#161C30]">
              <Calendar className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-300" />
              <span>{formatMonthLabel(month)}</span>
              <input
                type="month"
                value={month}
                onChange={(e) => handleMonthChange(e.target.value)}
                aria-label="Select month"
                className="absolute inset-0 cursor-pointer opacity-0"
              />
            </label>

            <button
              type="button"
              onClick={() => setGlobalModalOpen(true)}
              className="inline-flex h-8.5 items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 text-[11.5px] font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#111626] dark:text-slate-200 dark:hover:border-indigo-400/35"
            >
              <span>Base: {formatINR(globalPrice)}/mo</span>
              <span className="text-slate-400">·</span>
              <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-300">
                Edit
                <Pencil className="h-2.5 w-2.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={handleRecomputeLogs}
              disabled={recomputing}
              className="inline-flex h-8.5 items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 px-3.5 text-[11.5px] font-semibold text-white shadow-[0_4px_14px_rgba(99,102,241,0.28)] transition-all hover:brightness-110 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3 w-3 ${recomputing ? "animate-spin" : ""}`}
              />
              <span>Recompute Logs</span>
            </button>
          </div>
        </FadeUp>

        {/* Solid Dark Obsidian Table Container (3/10 subtle border tint, zero milky glare) */}
        <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs dark:border-white/[0.08] dark:bg-[#0E1320]">
          {/* Compact Toolbar */}
          <div className="space-y-2.5 border-b border-slate-200/80 px-4 py-3.5 dark:border-white/[0.07]">
            <div className="flex flex-col justify-between gap-2.5 xl:flex-row xl:items-center">
              <div className="min-w-0 shrink-0">
                <h2 className="font-heading text-sm font-bold tracking-tight text-slate-900 sm:text-[15px] dark:text-white">
                  Creators &amp; Hidden Performance Logs ({month})
                </h2>
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {totalItems} creator{totalItems === 1 ? "" : "s"} total
                  {activeQuickFilter === "price" && " · Price review suggested"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <form
                  onSubmit={handleSearchSubmit}
                  className="relative w-full sm:w-52"
                >
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={search}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearch(val);
                      if (val === "") {
                        setPage(1);
                        setAppliedSearch("");
                      }
                    }}
                    placeholder="Search creator name or city..."
                    className="h-8 rounded-lg border-slate-200 bg-slate-50 pl-8 text-[11.5px] dark:border-white/[0.09] dark:bg-[#0A0E18] dark:text-white"
                  />
                </form>

                <Select
                  value={statusFilter}
                  onValueChange={(val) => {
                    setStatusFilter(val);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 w-[118px] rounded-lg border-slate-200 bg-slate-50 text-[11.5px] dark:border-white/[0.09] dark:bg-[#0A0E18]">
                    <SelectValue>{STATUS_LABELS[statusFilter] || "All Status"}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Status</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="expired">Expired</SelectItem>
                    <SelectItem value="pending_payment">Pending</SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={sortBy}
                  onValueChange={(val) => {
                    setSortBy(val);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 w-[168px] rounded-lg border-slate-200 bg-slate-50 text-[11.5px] dark:border-white/[0.09] dark:bg-[#0A0E18]">
                    <SelectValue>{SORT_LABELS[sortBy] || "Sort: Success Score"}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="successScore">Sort: Success Score</SelectItem>
                    <SelectItem value="effectiveDeals">Sort: Review Deals</SelectItem>
                    <SelectItem value="reviewsCount">Sort: Reviews Count</SelectItem>
                    <SelectItem value="approachesCount">Sort: Approaches</SelectItem>
                    <SelectItem value="avgRating">Sort: Avg Rating</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Single-Click Mutually Exclusive Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-300"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => selectQuickFilter("all")}
                  aria-pressed={activeQuickFilter === "all"}
                  className={`inline-flex h-7 items-center whitespace-nowrap rounded-full border px-3 text-[11px] font-semibold transition-colors ${
                    activeQuickFilter === "all"
                      ? "border-indigo-500/40 bg-indigo-500/12 text-indigo-700 dark:border-indigo-400/35 dark:bg-indigo-500/15 dark:text-indigo-200"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-[#0A0E18] dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  All Creators
                </button>

                <button
                  type="button"
                  onClick={() => selectQuickFilter("price")}
                  aria-pressed={activeQuickFilter === "price"}
                  className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[11px] font-semibold transition-colors ${
                    activeQuickFilter === "price"
                      ? "border-violet-500/60 bg-violet-500/18 text-violet-800 dark:border-violet-400/55 dark:bg-violet-500/16 dark:text-violet-200"
                      : "border-violet-500/25 bg-violet-500/[0.06] text-violet-700 hover:bg-violet-500/12 dark:border-violet-500/25 dark:bg-[#12111D] dark:text-violet-300/80 dark:hover:border-violet-400/45 dark:hover:text-violet-200"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-500 dark:bg-violet-400" />
                  <span>Price Review Suggested Only</span>
                </button>
              </div>
            </div>
          </div>

          {/* 7-Column Compact Table — Fits cleanly at 100% browser zoom */}
          <div className="overflow-x-auto">
            <table className="w-full table-auto text-left text-[11.5px]">
              <thead className="border-b border-slate-200/80 bg-slate-50/90 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-white/[0.07] dark:bg-[#0A0E18] dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pl-4 pr-2">Creator</th>
                  <th className="whitespace-nowrap px-2 py-2.5">Status</th>
                  <th className="whitespace-nowrap px-2 py-2.5 text-center">Appr.</th>
                  <th className="whitespace-nowrap px-2 py-2.5">Deals (From Reviews)</th>
                  <th className="whitespace-nowrap px-2 py-2.5">Rating</th>
                  <th className="whitespace-nowrap px-2 py-2.5">Score</th>
                  <th className="whitespace-nowrap px-2 py-2.5">Next Price</th>
                  <th className="whitespace-nowrap py-2.5 pl-2 pr-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.05]">
                {loading ? (
                  Array.from({ length: Math.min(6, limit) }).map((_, i) => (
                    <tr key={i}>
                      <td colSpan={8} className="px-4 py-2.5">
                        <Skeleton className="h-8 w-full rounded-lg" />
                      </td>
                    </tr>
                  ))
                ) : creators.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-12 text-center text-xs text-muted-foreground"
                    >
                      No creators match these filters for {month}.
                    </td>
                  </tr>
                ) : (
                  creators.map((c) => {
                    const score = c.successScore ?? 0;
                    return (
                      <tr
                        key={c._id}
                        className="align-middle transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
                      >
                        {/* CREATOR — Solid dark avatar in dark mode (zero white bleed!) */}
                        <td className="py-2.5 pl-4 pr-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-full border border-indigo-200 bg-indigo-50 text-[10.5px] font-bold text-indigo-700 dark:border-white/[0.14] dark:bg-[#1A2138] dark:text-indigo-100">
                              {getInitials(c.displayName)}
                            </div>
                            <div className="min-w-0 max-w-[190px]">
                              <div className="flex items-center gap-1">
                                <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                                  {c.displayName}
                                </p>
                                {c.isVerified && (
                                  <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500 dark:text-emerald-400" />
                                )}
                              </div>
                              <p className="truncate text-[10.5px] text-muted-foreground">
                                {c.userId?.email || c.city || "—"}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* STATUS */}
                        <td className="px-2 py-2.5">
                          <StatusPill status={c.subscriptionStatus} />
                        </td>

                        {/* APPROACHES */}
                        <td className="px-2 py-2.5 text-center text-xs font-semibold text-slate-900 tabular-nums dark:text-white">
                          {c.approachesCount ?? 0}
                        </td>

                        {/* DEALS (FROM REVIEWS) */}
                        <td className="whitespace-nowrap px-2 py-2.5 tabular-nums">
                          {(() => {
                            const count =
                              c.reviewDealsCount ??
                              c.completedDealReviewsCount ??
                              c.effectiveDealsCount ??
                              0;
                            return (
                              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                {count} {count === 1 ? "deal" : "deals"}
                              </span>
                            );
                          })()}
                        </td>

                        {/* RATING */}
                        <td className="whitespace-nowrap px-2 py-2.5 tabular-nums">
                          <p className="text-xs font-semibold text-amber-600 dark:text-amber-300">
                            {c.avgRating ? `${c.avgRating.toFixed(1)} ★` : "—"}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {c.reviewsCount ?? 0} rev
                          </p>
                        </td>

                        {/* SUCCESS SCORE */}
                        <td className="px-2 py-2.5">
                          <div className="w-[104px] space-y-1">
                            <div className="flex items-center justify-between text-[10.5px] tabular-nums">
                              <span
                                className={`font-semibold ${
                                  score >= 70
                                    ? "text-emerald-600 dark:text-emerald-300"
                                    : score >= 40
                                      ? "text-amber-600 dark:text-amber-300"
                                      : "text-rose-600 dark:text-rose-400"
                                }`}
                              >
                                {score}/100
                              </span>
                              <span className="text-muted-foreground">
                                {c.conversionRate ?? 0}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.08]">
                              <div
                                className={`h-full rounded-full ${scoreBarGradient(score)}`}
                                style={{
                                  width: `${Math.min(100, Math.max(score > 0 ? 4 : 0, score))}%`,
                                }}
                              />
                            </div>
                          </div>
                        </td>

                        {/* NEXT PRICE */}
                        <td className="px-2 py-2.5 tabular-nums">
                          <div className="flex flex-col items-start gap-1">
                            <div className="flex items-center gap-1 whitespace-nowrap">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">
                                {formatINR(c.nextPayableAmount ?? globalPrice)}
                              </span>
                              {c.wasCustomPrice && (
                                <span className="rounded-full border border-sky-500/35 bg-sky-500/12 px-1.5 py-0.5 text-[9.5px] font-semibold text-sky-700 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-300">
                                  Custom
                                </span>
                              )}
                            </div>
                            {c.priceReviewSuggested && (
                              <span className="inline-flex whitespace-nowrap rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium text-violet-700 dark:border-violet-400/30 dark:bg-violet-500/[0.12] dark:text-violet-200">
                                Suggested: {formatINR(c.suggestedNextPrice)}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* ACTIONS */}
                        <td className="whitespace-nowrap py-2.5 pl-2 pr-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openDrilldown(c)}
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.12] dark:bg-[#141A2B] dark:text-slate-200 dark:hover:bg-[#1C243A]"
                            >
                              <Eye className="h-3 w-3" />
                              <span>Logs</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openCustomPriceModal(c)}
                              className="inline-flex h-7 items-center rounded-lg bg-gradient-to-r from-indigo-500 to-violet-500 px-2.5 text-[11px] font-semibold text-white transition-all hover:brightness-110"
                            >
                              Price
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Compact Bottom Pagination Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 px-4 py-2.5 dark:border-white/[0.07]">
            <p className="text-[11px] text-muted-foreground tabular-nums">
              Showing{" "}
              <strong className="font-semibold text-foreground">
                {startIdx}–{endIdx}
              </strong>{" "}
              of{" "}
              <strong className="font-semibold text-foreground">
                {totalItems}
              </strong>{" "}
              creators
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                  className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.1] dark:bg-[#0A0E18] dark:text-slate-300 dark:hover:bg-[#161C30]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>

                {pageNumbers.map((num, i) => {
                  const prev = pageNumbers[i - 1];
                  const showEllipsis = prev && num - prev > 1;
                  return (
                    <div key={num} className="inline-flex items-center gap-1">
                      {showEllipsis && (
                        <span className="px-0.5 text-[11px] text-muted-foreground">
                          …
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setPage(num)}
                        className={`inline-flex size-7 items-center justify-center rounded-lg border text-[11px] font-semibold tabular-nums transition-colors ${
                          num === page
                            ? "border-indigo-500/40 bg-indigo-500/12 text-indigo-700 dark:border-white/20 dark:bg-[#1E253D] dark:text-white"
                            : "border-transparent text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                        }`}
                      >
                        {num}
                      </button>
                    </div>
                  );
                })}

                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Next page"
                  className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.1] dark:bg-[#0A0E18] dark:text-slate-300 dark:hover:bg-[#161C30]"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="hidden sm:inline">Rows:</span>
                <Select
                  value={String(limit)}
                  onValueChange={(val) => {
                    setLimit(Number(val));
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-7 w-14 rounded-lg border-slate-200 bg-slate-50 text-[11px] tabular-nums dark:border-white/[0.1] dark:bg-[#0A0E18]">
                    <SelectValue>{String(limit)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="6">6</SelectItem>
                    <SelectItem value="10">10</SelectItem>
                    <SelectItem value="20">20</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </section>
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

      {/* Set Custom Price Modal */}
      <Dialog
        open={Boolean(priceTarget)}
        onOpenChange={(o) => !o && setPriceTarget(null)}
      >
        <DialogContent className="border-slate-200 bg-white sm:max-w-md dark:border-white/15 dark:bg-[#111524]">
          <DialogHeader>
            <DialogTitle>
              Set Custom Next-Month Price — {priceTarget?.displayName}
            </DialogTitle>
            <DialogDescription>
              Current effective price:{" "}
              <strong>
                {formatINR(priceTarget?.nextPayableAmount ?? globalPrice)}
              </strong>
              . Leave amount blank to revert to default {formatINR(globalPrice)}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveCustomPrice} className="space-y-4">
            {priceTarget?.suggestedNextPrice && (
              <div className="flex items-center justify-between rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 py-2 text-xs text-violet-700 dark:border-violet-400/30 dark:bg-violet-500/12 dark:text-violet-200">
                <span>
                  System suggestion:{" "}
                  <strong>{formatINR(priceTarget.suggestedNextPrice)}</strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCustomAmount(String(priceTarget.suggestedNextPrice))
                  }
                  className="font-semibold underline hover:opacity-80"
                >
                  Quick fill
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs">
                Next Cycle Amount (₹) <span className="text-red-500">*</span>
              </Label>
              <Input
                type="number"
                min={1}
                placeholder={`Leave empty for default (${globalPrice})`}
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Reason / Note for Creator</Label>
              <Input
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder="e.g., High verified deal volume & 4.7 rating"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={resetAfterPayment}
                onChange={(e) => setResetAfterPayment(e.target.checked)}
                className="rounded border-slate-300 dark:border-white/20"
              />
              Reset to base price after one renewal
            </label>

            <p className="text-[11px] text-muted-foreground">
              Saving immediately sends an in-app notification &amp; email to the
              creator with their updated next-month amount.
            </p>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPriceTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={savingCustom}>
                {savingCustom && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Custom Price
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Hidden Creator Log Drilldown Modal */}
      <Dialog open={drilldownOpen} onOpenChange={setDrilldownOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto border-slate-200 bg-white sm:max-w-3xl dark:border-white/15 dark:bg-[#111524]">
          <DialogHeader>
            <DialogTitle>
              Hidden Creator Logs — {drilldownData?.creator?.displayName || ""}
            </DialogTitle>
            <DialogDescription>
              Strictly Admin-only audit view (hidden from creators &amp; public).
            </DialogDescription>
          </DialogHeader>

          {drilldownLoading ? (
            <Skeleton className="h-48 w-full rounded-xl" />
          ) : drilldownData ? (
            <Tabs defaultValue="monthly" className="space-y-4">
              <TabsList className="flex flex-wrap gap-1 bg-slate-100 p-1 dark:bg-white/[0.04]">
                <TabsTrigger value="monthly" className="text-xs">
                  Monthly Hidden Logs
                </TabsTrigger>
                <TabsTrigger value="reviews" className="text-xs">
                  User Reviews
                </TabsTrigger>
                <TabsTrigger value="payments" className="text-xs">
                  Payment History
                </TabsTrigger>
              </TabsList>

              <TabsContent value="monthly" className="space-y-2">
                {(drilldownData.monthlyLogs || []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">No monthly logs yet.</p>
                ) : (
                  (drilldownData.monthlyLogs || []).map((log) => (
                    <div
                      key={log._id}
                      className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                    >
                      <div className="flex items-center justify-between">
                        <strong className="text-slate-900 dark:text-white">
                          {log.monthKey}
                        </strong>
                        <span className="font-semibold text-indigo-600 dark:text-indigo-300">
                          Score: {log.successScore}/100 ({log.conversionRate}%)
                        </span>
                      </div>
                      <p className="text-muted-foreground">
                        Approaches: {log.approachesCount ?? 0} • Reviews:{" "}
                        {log.reviewsCount ?? 0} ({log.avgRating ? `${log.avgRating}★` : "—"}) •
                        Review Deals:{" "}
                        <strong className="text-foreground">
                          {log.reviewDealsCount ?? log.completedDealReviewsCount ?? 0}
                        </strong>
                      </p>
                    </div>
                  ))
                )}
              </TabsContent>

              <TabsContent value="reviews" className="space-y-2">
                {(drilldownData.reviews || []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">No reviews yet.</p>
                ) : (
                  (drilldownData.reviews || []).map((r) => (
                    <div
                      key={r._id}
                      className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                    >
                      <div className="flex items-center justify-between">
                        <strong className="text-slate-900 dark:text-white">
                          {r.reviewerId?.name || "Brand"} ({r.reviewerId?.email || ""})
                        </strong>
                        <span className="font-semibold text-amber-600 dark:text-amber-300">
                          {r.rating} ★
                        </span>
                      </div>
                      <p className="text-muted-foreground">{r.comment}</p>
                    </div>
                  ))
                )}
              </TabsContent>

              <TabsContent value="payments" className="space-y-2">
                {(drilldownData.transactions || []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No subscription transactions yet.
                  </p>
                ) : (
                  (drilldownData.transactions || []).map((tx) => (
                    <div
                      key={tx._id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          Cycle #{tx.billingCycleNumber} — {tx.status}
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {tx.gatewayOrderId}
                        </p>
                      </div>
                      <span className="font-bold tabular-nums">
                        {formatINR(tx.amount)}
                      </span>
                    </div>
                  ))
                )}
              </TabsContent>
            </Tabs>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
