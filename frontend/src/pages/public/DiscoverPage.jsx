import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { AlertCircle, ChevronLeft, ChevronRight, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { searchService } from "@/services/search.service";
import { collaborationService } from "@/services/collaboration.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import AiSearchBar from "@/components/search/AiSearchBar";
import FilterBar from "@/components/filters/FilterBar";
import InfluencerCard from "@/components/cards/InfluencerCard";
import InfluencerDetailPanel from "@/components/cards/InfluencerDetailPanel";
import { FadeUp } from "@/components/common/MotionPrimitives";

const DEFAULT_FILTERS = {
  city: "",
  niche: "",
  promotionMode: "",
  maxPriceINR: "",
  minFollowers: "",
  verifiedOnly: "",
  fastRespondersOnly: "",
  sortBy: "followers_desc",
  page: 1,
};

export default function DiscoverPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo(
    () => ({
      city: searchParams.get("city") || "",
      niche: searchParams.get("niche") || "",
      promotionMode: searchParams.get("promotionMode") || "",
      maxPriceINR: searchParams.get("maxPriceINR") || "",
      minFollowers: searchParams.get("minFollowers") || "",
      verifiedOnly: searchParams.get("verifiedOnly") || "",
      fastRespondersOnly: searchParams.get("fastRespondersOnly") || "",
      sortBy: searchParams.get("sortBy") || "followers_desc",
      page: Number(searchParams.get("page") || 1),
    }),
    [searchParams]
  );

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selectedInfluencer, setSelectedInfluencer] = useState(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const [aiQuery, setAiQuery] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState(null);

  const [savedIds, setSavedIds] = useState(new Set());

  // Sync saved bookmarks for logged-in users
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
        const ids = new Set(
          (data?.items || [])
            .map((entry) => entry?.influencer?._id || entry?._id)
            .filter(Boolean)
        );
        setSavedIds(ids);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  // Fetch filtered/all influencers whenever filters change (unless in AI mode)
  useEffect(() => {
    if (aiResult) return;

    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await searchService.filterSearch({
          ...filters,
          limit: 20,
        });
        if (!active) return;
        const list = data?.items || [];
        setItems(list);
        setPagination(data?.pagination || null);
        setSelectedInfluencer((prev) => {
          if (prev && list.some((i) => i._id === prev._id)) {
            return list.find((i) => i._id === prev._id);
          }
          return list[0] || null;
        });
      } catch (err) {
        if (!active) return;
        setError(getApiErrorMessage(err, "Unable to load creators right now."));
      } finally {
        if (active) setLoading(false);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [filters, aiResult]);

  const updateFilters = useCallback(
    (patch) => {
      setAiResult(null);
      const next = { ...filters, ...patch, page: patch.page ?? 1 };
      const params = new URLSearchParams();
      Object.entries(next).forEach(([k, v]) => {
        if (v !== "" && v !== undefined && v !== null) {
          if (k === "sortBy" && v === "followers_desc") return;
          if (k === "page" && Number(v) === 1) return;
          params.set(k, String(v));
        }
      });
      setSearchParams(params);
    },
    [filters, setSearchParams]
  );

  const handleClearFilters = () => {
    setAiResult(null);
    setAiQuery("");
    setSearchParams(new URLSearchParams());
  };

  const handleAiSearch = async (queryText) => {
    setAiLoading(true);
    setError(null);
    try {
      const data = await searchService.chatSearch({
        query: queryText,
        limit: 12,
      });
      setAiResult(data);
      const list = data?.influencers || [];
      setItems(list);
      setPagination(null);
      setSelectedInfluencer(list[0] || null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "AI search failed. Try again."));
    } finally {
      setAiLoading(false);
    }
  };

  const handleResetAi = () => {
    setAiResult(null);
    setAiQuery("");
  };

  const handleSelectInfluencer = (inf) => {
    setSelectedInfluencer(inf);
    if (window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }
  };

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
      toast.success(res?.saved ? "Creator saved" : "Removed from saved");
    } catch (err) {
      // Revert on failure
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (wasSaved) next.add(influencerId);
        else next.delete(influencerId);
        return next;
      });
      toast.error(getApiErrorMessage(err, "Could not update bookmark"));
    }
  };

  const activeListLoading = loading || aiLoading;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
      {/* Hero + Multilingual AI Search */}
      <FadeUp className="space-y-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Discover Local & Regional Creators
          </h1>
          <p className="text-sm text-muted-foreground">
            Browse verified influencers across India or describe your campaign in
            any language to find an instant match.
          </p>
        </div>

        <AiSearchBar
          query={aiQuery}
          onQueryChange={setAiQuery}
          onSearch={handleAiSearch}
          onReset={handleResetAi}
          loading={aiLoading}
          aiResult={aiResult}
        />

        <FilterBar
          filters={filters}
          onChange={updateFilters}
          onClear={handleClearFilters}
          disabled={aiLoading}
        />
      </FadeUp>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {activeListLoading
            ? "Loading creators..."
            : aiResult
            ? `Showing ${items.length} AI-matched creator${
                items.length === 1 ? "" : "s"
              }`
            : `Showing ${items.length} of ${
                pagination?.totalItems ?? items.length
              } active creators`}
        </span>
      </div>

      {/* Master-Detail Split View */}
      {error ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50/50 p-10 text-center">
          <AlertCircle className="h-8 w-8 text-red-600" />
          <p className="mt-2 text-sm font-medium text-red-900">{error}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={handleClearFilters}
          >
            Retry
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left Rail: Creator Cards */}
          <div className="lg:col-span-5 space-y-3">
            {activeListLoading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-border bg-white p-4 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-11 w-11 rounded-full" />
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-40" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Skeleton className="h-5 w-16 rounded-full" />
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </div>
                  <Skeleton className="h-4 w-full" />
                </div>
              ))
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-white p-10 text-center">
                <Users className="h-9 w-9 text-muted-foreground/50" />
                <h3 className="mt-3 text-sm font-semibold text-foreground">
                  No creators matched these filters
                </h3>
                <p className="mt-1 text-xs text-muted-foreground max-w-xs">
                  Try widening your budget, clearing the city filter, or browsing
                  all registered creators.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={handleClearFilters}
                >
                  Reset & Browse All Creators
                </Button>
              </div>
            ) : (
              <>
                {items.map((inf) => (
                  <InfluencerCard
                    key={inf._id}
                    influencer={inf}
                    isSelected={selectedInfluencer?._id === inf._id}
                    isSaved={savedIds.has(inf._id)}
                    onSelect={handleSelectInfluencer}
                    onToggleSave={handleToggleSave}
                  />
                ))}

                {/* Pagination */}
                {pagination && pagination.totalPages > 1 && (
                  <div className="flex items-center justify-between pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={filters.page <= 1}
                      onClick={() => updateFilters({ page: filters.page - 1 })}
                    >
                      <ChevronLeft className="mr-1 h-4 w-4" />
                      Previous
                    </Button>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      Page {pagination.page} of {pagination.totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!pagination.hasNextPage}
                      onClick={() => updateFilters({ page: filters.page + 1 })}
                    >
                      Next
                      <ChevronRight className="ml-1 h-4 w-4" />
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Right Sticky Inspector (Desktop) */}
          <div className="hidden lg:block lg:col-span-7 lg:sticky lg:top-20">
            <InfluencerDetailPanel
              influencer={selectedInfluencer}
              isSaved={
                selectedInfluencer
                  ? savedIds.has(selectedInfluencer._id)
                  : false
              }
              onToggleSave={handleToggleSave}
              searchQuery={aiResult ? aiQuery : filters.city || filters.niche}
            />
          </div>
        </div>
      )}

      {/* Mobile Slide-Over Detail Sheet */}
      <Sheet open={mobileSheetOpen} onOpenChange={setMobileSheetOpen}>
        <SheetContent
          side="bottom"
          className="h-[88vh] overflow-y-auto rounded-t-2xl p-4 sm:p-6 lg:hidden"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>
              {selectedInfluencer?.displayName || "Creator Profile"}
            </SheetTitle>
          </SheetHeader>
          <InfluencerDetailPanel
            influencer={selectedInfluencer}
            isSaved={
              selectedInfluencer ? savedIds.has(selectedInfluencer._id) : false
            }
            onToggleSave={handleToggleSave}
            searchQuery={aiResult ? aiQuery : filters.city || filters.niche}
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}
