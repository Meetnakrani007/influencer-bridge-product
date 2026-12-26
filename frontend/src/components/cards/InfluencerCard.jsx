import {
  BadgeCheck,
  Bookmark,
  Clock,
  MapPin,
  Sparkles,
  Users,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  capitalizeWords,
  formatFollowers,
  formatINR,
  getInitials,
} from "@/utils/formatters";

export default function InfluencerCard({
  influencer,
  isSelected,
  isSaved,
  onSelect,
  onToggleSave,
}) {
  const cityLabel = capitalizeWords(influencer?.location?.city || "India");
  const extraCitiesCount = Math.max(
    0,
    (influencer?.location?.serviceableCities?.length || 0) - 1
  );
  const topNiches = (influencer?.niches || []).slice(0, 3);
  const responseLabel =
    influencer?.responseStats?.typicalResponseLabel || "New on platform";
  const isFastResponder =
    influencer?.responseStats?.avgResponseHours !== null &&
    influencer?.responseStats?.avgResponseHours !== undefined &&
    influencer.responseStats.avgResponseHours <= 24;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(influencer)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(influencer);
        }
      }}
      className={`group relative rounded-xl border bg-white p-4 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
        isSelected
          ? "border-primary ring-2 ring-primary/15 shadow-sm"
          : "border-border hover:border-slate-300 hover:shadow-xs"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <Avatar className="h-11 w-11 border border-border shrink-0">
            <AvatarImage
              src={influencer?.avatarUrl || undefined}
              alt={influencer?.displayName}
            />
            <AvatarFallback className="bg-primary/10 text-primary text-sm font-semibold">
              {getInitials(influencer?.displayName)}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="truncate text-sm font-semibold text-foreground">
                {influencer?.displayName}
              </h3>
              {influencer?.isVerified && (
                <BadgeCheck className="h-4 w-4 shrink-0 text-primary" />
              )}
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0" />
                {cityLabel}
              </span>
              {extraCitiesCount > 0 && (
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                  +{extraCitiesCount} cities
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave?.(influencer._id);
          }}
          aria-label={isSaved ? "Remove bookmark" : "Save creator"}
          className={`rounded-lg p-1.5 transition-colors ${
            isSaved
              ? "bg-primary/10 text-primary"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <Bookmark
            className="h-4 w-4"
            fill={isSaved ? "currentColor" : "none"}
          />
        </button>
      </div>

      {/* Niches */}
      {topNiches.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {topNiches.map((niche) => (
            <Badge
              key={niche}
              variant="secondary"
              className="rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize"
            >
              {niche}
            </Badge>
          ))}
        </div>
      )}

      {/* Metrics Row */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/60 text-xs">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 font-semibold text-foreground tabular-nums">
            <Users className="h-3.5 w-3.5 text-muted-foreground" />
            {formatFollowers(influencer?.maxFollowers)}
          </span>
          <span className="font-semibold text-foreground tabular-nums">
            {formatINR(influencer?.startingPriceINR)}
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
            isFastResponder
              ? "bg-emerald-50 text-emerald-700"
              : "bg-muted text-muted-foreground"
          }`}
        >
          <Clock className="h-3 w-3" />
          {responseLabel}
        </span>
      </div>

      {/* AI Match Reason Strip */}
      {influencer?.matchReason && (
        <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-indigo-50/70 px-2.5 py-1.5 text-[11px] text-indigo-900">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="line-clamp-2">{influencer.matchReason}</span>
        </div>
      )}
    </div>
  );
}
