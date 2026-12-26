import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  AlertCircle,
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { searchService } from "@/services/search.service";
import { collaborationService } from "@/services/collaboration.service";
import {
  PROMOTION_MODE_LABELS,
  PROMOTION_MODES,
  SORT_LABELS,
  SORT_OPTIONS,
} from "@/constants/enums";
import {
  capitalizeWords,
  formatFollowers,
  formatINR,
  getApiErrorMessage,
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import CreatorCard from "@/components/cards/CreatorCard";
import { FadeUp } from "@/components/common/MotionPrimitives";
import { cn } from "@/lib/utils";

export default function ExplorePage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo(
    () => ({
      q: searchParams.get("q") || "",
      city: searchParams.get("city") || "",
      niche: searchParams.get("niche") || "",
      promotionMode: searchParams.get("promotionMode") || "",
      maxPriceINR: searchParams.get("maxPriceINR") || "",
      minFollowers: searchParams.get("minFollowers") || "",
      verifiedOnly: searchParams.get("verifiedOnly") === "true",
      fastRespondersOnly: searchParams.get("fastRespondersOnly") === "true",
      sortBy: searchParams.get("sortBy") || "followers_desc",
      page: Number(searchParams.get("page") || 1),
    }),
    [searchParams]
  );

  const [quickSearch, setQuickSearch] = useState(filters.q);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draft, setDraft] = useState({
    city: filters.city,
    niche: filters.niche,
    promotionMode: filters.promotionMode || "ALL",
    maxPriceINR: filters.maxPriceINR,
    minFollowers: filters.minFollowers,
  });

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [savedIds, setSavedIds] = useState(new Set());

  useEffect(() => {
    setQuickSearch(filters.q);
  }, [filters.q]);

  useEffect(() => {
    if (drawerOpen) {
      setDraft({
        city: filters.city,
        niche: filters.niche,
        promotionMode: filters.promotionMode || "ALL",
        maxPriceINR: filters.maxPriceINR,
        minFollowers: filters.minFollowers,
      });
    }
  }, [drawerOpen, filters]);

  const updateFilters = useCallback(
    (patch) => {
      const next = { ...filters, ...patch, page: patch.page ?? 1 };
      const params = new URLSearchParams();
      Object.entries(next).forEach(([k, v]) => {
        if (k === "verifiedOnly" || k === "fastRespondersOnly") {
          if (v) params.set(k, "true");
          return;
        }
        if (k === "sortBy") {
          if (v && v !== "followers_desc") params.set(k, v);
          return;
        }
        if (k === "page") {
          if (Number(v) > 1) params.set(k, String(v));
          return;
        }
        if (v !== "" && v !== undefined && v !== null && v !== "ALL") {
          params.set(k, String(v));
        }
      });
      setSearchParams(params);
    },
    [filters, setSearchParams]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      if (quickSearch.trim() !== filters.q) {
        updateFilters({ q: quickSearch.trim() });
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [quickSearch, filters.q, updateFilters]);

  useEffect(() => {
    if (!isAuthenticated) {
      setSavedIds(new Set());
      return;
    }
    let active = true;
    collaborationService
      .listSaved({ page: 1, limit: 50 })
      .then((data) => {
        if (!active) return;
        setSavedIds(
          new Set(
            (data?.items || [])
              .map((entry) => entry?.influencer?._id || entry?._id)
              .filter(Boolean)
          )
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    searchService
      .filterSearch({
        q: filters.q || undefined,
        city: filters.city || undefined,
        niche: filters.niche || undefined,
        promotionMode: filters.promotionMode || undefined,
        maxPriceINR: filters.maxPriceINR || undefined,
        minFollowers: filters.minFollowers || undefined,
        verifiedOnly: filters.verifiedOnly ? "true" : undefined,
        fastRespondersOnly: filters.fastRespondersOnly ? "true" : undefined,
        sortBy: filters.sortBy,
        page: filters.page,
        limit: 12,
      })
      .then((data) => {
        if (!active) return;
        setItems(data?.items || []);
        setPagination(data?.pagination || null);
      })
      .catch((err) => {
        if (!active) return;
        setError(getApiErrorMessage(err, "Unable to load creators right now."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filters]);

  const handleToggleSave = async (influencerId) => {
    if (!isAuthenticated) {
      toast("Log in to bookmark creators");
      navigate("/login");
      return;
    }
    const wasSaved = savedIds.has(influencerId);
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (wasSaved) next.delete(influencerId);
      else next.add(influencerId);
      return next;
    });
    try {
      const res = await collaborationService.toggleSaved(influencerId);
      window.dispatchEvent(new CustomEvent("ib:saved-updated"));
      toast.success(res?.saved ? "Creator saved" : "Removed from saved");
    } catch (err) {
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (wasSaved) next.add(influencerId);
        else next.delete(influencerId);
        return next;
      });
      toast.error(getApiErrorMessage(err, "Could not update bookmark"));
    }
  };

  const handleApplyDrawer = () => {
    updateFilters({
      city: draft.city.trim(),
      niche: draft.niche.trim(),
      promotionMode: draft.promotionMode === "ALL" ? "" : draft.promotionMode,
      maxPriceINR: draft.maxPriceINR,
      minFollowers: draft.minFollowers,
    });
    setDrawerOpen(false);
  };

  const handleResetAll = () => {
    setQuickSearch("");
    setSearchParams(new URLSearchParams());
    setDrawerOpen(false);
  };

  const drawerFilterCount = [
    filters.city,
    filters.niche,
    filters.promotionMode,
    filters.maxPriceINR,
    filters.minFollowers,
  ].filter(Boolean).length;

  const activeChips = [];
  if (filters.q) {
    activeChips.push({
      key: "q",
      label: `Search: “${filters.q}”`,
      onRemove: () => {
        setQuickSearch("");
        updateFilters({ q: "" });
      },
    });
  }
  if (filters.city) {
    activeChips.push({
      key: "city",
      label: `City: ${capitalizeWords(filters.city)}`,
      onRemove: () => updateFilters({ city: "" }),
    });
  }
  if (filters.niche) {
    activeChips.push({
      key: "niche",
      label: `Niche: ${capitalizeWords(filters.niche)}`,
      onRemove: () => updateFilters({ niche: "" }),
    });
  }
  if (filters.promotionMode) {
    activeChips.push({
      key: "promotionMode",
      label: PROMOTION_MODE_LABELS[filters.promotionMode] || filters.promotionMode,
      onRemove: () => updateFilters({ promotionMode: "" }),
    });
  }
  if (filters.maxPriceINR) {
    activeChips.push({
      key: "maxPriceINR",
      label: `Under ${formatINR(filters.maxPriceINR)}`,
      onRemove: () => updateFilters({ maxPriceINR: "" }),
    });
  }
  if (filters.minFollowers) {
    activeChips.push({
      key: "minFollowers",
      label: `${formatFollowers(filters.minFollowers)}+ reach`,
      onRemove: () => updateFilters({ minFollowers: "" }),
    });
  }
  if (filters.verifiedOnly) {
    activeChips.push({
      key: "verifiedOnly",
      label: "Verified Only",
      onRemove: () => updateFilters({ verifiedOnly: false }),
    });
  }
  if (filters.fastRespondersOnly) {
    activeChips.push({
      key: "fastRespondersOnly",
      label: "Replies ≤ 24h",
      onRemove: () => updateFilters({ fastRespondersOnly: false }),
    });
  }

  const totalItems = pagination?.totalItems ?? items.length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      {/* Bold Editorial Header */}
      <FadeUp className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-heading text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            Explore Verified{" "}
            <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-emerald-400 bg-clip-text text-transparent">
              Creators
            </span>
          </h1>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {loading
              ? "Updating..."
              : `${totalItems.toLocaleString("en-IN")} Live Creator${
                  totalItems === 1 ? "" : "s"
                }`}
          </span>
        </div>
        <p className="max-w-xl text-sm text-muted-foreground">
          Discover regional voices across India, compare transparent rates, and
          connect directly with zero commissions.
        </p>
      </FadeUp>

      {/* Crisp Unified Control Bar with Subtle Top Glow */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-3 shadow-sm">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-indigo-500/60 to-transparent" />

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={quickSearch}
              onChange={(e) => setQuickSearch(e.target.value)}
              placeholder="Search name, city, or niche..."
              className="pl-10 pr-8"
            />
            {quickSearch && (
              <button
                type="button"
                onClick={() => {
                  setQuickSearch("");
                  updateFilters({ q: "" });
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="w-[175px] shrink-0">
            <Select
              value={filters.sortBy}
              onValueChange={(val) => updateFilters({ sortBy: val })}
            >
              <SelectTrigger>
                <SelectValue>
                  {SORT_LABELS[filters.sortBy] || "Most Followers"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <button
            type="button"
            onClick={() => updateFilters({ verifiedOnly: !filters.verifiedOnly })}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-all",
              filters.verifiedOnly
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                : "border-border bg-inset text-text-secondary hover:bg-muted"
            )}
          >
            <BadgeCheck className="h-3.5 w-3.5" />
            Verified
          </button>

          <button
            type="button"
            onClick={() =>
              updateFilters({ fastRespondersOnly: !filters.fastRespondersOnly })
            }
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-all",
              filters.fastRespondersOnly
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                : "border-border bg-inset text-text-secondary hover:bg-muted"
            )}
          >
            <Clock className="h-3.5 w-3.5" />
            Replies ≤ 24h
          </button>

          <Button
            type="button"
            variant="outline"
            size="default"
            className="h-10 px-4"
            onClick={() => setDrawerOpen(true)}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Filters</span>
            {drawerFilterCount > 0 && (
              <span className="ml-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white tabular-nums">
                {drawerFilterCount}
              </span>
            )}
          </Button>
        </div>
      </div>

      {/* Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onRemove}
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20 dark:text-indigo-300"
            >
              <span>{chip.label}</span>
              <X className="h-3 w-3" />
            </button>
          ))}
          <button
            type="button"
            onClick={handleResetAll}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="h-3 w-3" />
            Reset all
          </button>
        </div>
      )}

      {/* Results Grid */}
      {error ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-destructive/30 bg-destructive/10 p-10 text-center">
          <AlertCircle className="h-8 w-8 text-destructive" />
          <p className="mt-2 text-sm font-medium text-foreground">{error}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={handleResetAll}
          >
            Retry
          </Button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="space-y-4 rounded-2xl border border-border bg-card p-5"
            >
              <div className="flex items-center gap-3">
                <Skeleton className="h-13 w-13 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
              <div className="flex gap-2">
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-12 w-full" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center space-y-3 rounded-2xl border border-dashed border-border bg-card p-12 text-center">
          <Users className="h-10 w-10 text-muted-foreground/50" />
          <h3 className="font-heading text-base font-semibold text-foreground">
            No creators matched your filters
          </h3>
          <p className="max-w-sm text-xs text-muted-foreground">
            Try clearing a filter or raising your budget to explore more creators.
          </p>
          <Button variant="outline" size="sm" onClick={handleResetAll}>
            Reset Filters
          </Button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((inf) => (
              <CreatorCard
                key={inf._id}
                influencer={inf}
                isSaved={savedIds.has(inf._id)}
                onToggleSave={handleToggleSave}
              />
            ))}
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border pt-5">
              <Button
                variant="outline"
                size="sm"
                disabled={filters.page <= 1}
                onClick={() => updateFilters({ page: filters.page - 1 })}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <span className="text-xs font-medium text-muted-foreground tabular-nums">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={!pagination.hasNextPage}
                onClick={() => updateFilters({ page: filters.page + 1 })}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </>
      )}

      {/* Right-Side Filter Drawer */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="right">
          <SheetHeader className="border-b border-border">
            <SheetTitle>Filter Creators</SheetTitle>
            <SheetDescription>
              Narrow results by city, niche, campaign mode, budget, and reach.
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            <div className="space-y-1.5">
              <Label htmlFor="drawer-city" className="text-xs font-medium">
                City
              </Label>
              <Input
                id="drawer-city"
                value={draft.city}
                onChange={(e) => setDraft((d) => ({ ...d, city: e.target.value }))}
                placeholder="e.g., Surat, Mumbai, Ahmedabad"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="drawer-niche" className="text-xs font-medium">
                Niche / Category
              </Label>
              <Input
                id="drawer-niche"
                value={draft.niche}
                onChange={(e) => setDraft((d) => ({ ...d, niche: e.target.value }))}
                placeholder="e.g., fashion, jewelry, food, tech"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Promotion Mode</Label>
              <Select
                value={draft.promotionMode || "ALL"}
                onValueChange={(val) =>
                  setDraft((d) => ({ ...d, promotionMode: val }))
                }
              >
                <SelectTrigger>
                  <SelectValue>
                    {PROMOTION_MODE_LABELS[draft.promotionMode || "ALL"] ||
                      "All Modes"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {PROMOTION_MODES.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="drawer-budget" className="text-xs font-medium">
                Max Starting Budget (₹)
              </Label>
              <Input
                id="drawer-budget"
                type="number"
                min={0}
                value={draft.maxPriceINR}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, maxPriceINR: e.target.value }))
                }
                placeholder="e.g., 15000"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="drawer-followers" className="text-xs font-medium">
                Minimum Followers
              </Label>
              <Input
                id="drawer-followers"
                type="number"
                min={0}
                value={draft.minFollowers}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, minFollowers: e.target.value }))
                }
                placeholder="e.g., 20000"
              />
            </div>
          </div>

          <SheetFooter className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-row">
            <Button variant="outline" onClick={handleResetAll}>
              Reset All
            </Button>
            <Button variant="primary" onClick={handleApplyDrawer}>
              Apply Filters
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
