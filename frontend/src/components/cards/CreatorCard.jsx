import { Link } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  Bookmark,
  Clapperboard,
  MapPin,
  Radio,
  Star,
  Timer,
} from "lucide-react";
import { PlatformIcon } from "@/components/common/PlatformIcon";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  capitalizeWords,
  formatFollowers,
  getInitials,
} from "@/utils/formatters";
import { normalizeCreator } from "@/utils/normalizeCreator";
import { cn } from "@/lib/utils";

function getPlatformIconColor(name) {
  switch (String(name || "").toLowerCase()) {
    case "instagram":
      return "text-rose-400";
    case "youtube":
      return "text-red-500";
    default:
      return "text-indigo-300 dark:text-slate-300";
  }
}

function formatShortResponseLabel(responseStats) {
  const hrs = responseStats?.avgResponseHours;
  if (hrs !== null && hrs !== undefined && Number.isFinite(Number(hrs))) {
    const n = Number(hrs);
    if (n <= 1) return "Replies < 1h";
    if (n <= 2) return "Replies < 2h";
    if (n <= 6) return "Replies < 6h";
    if (n <= 12) return "Replies < 12h";
    if (n <= 24) return "Replies < 24h";
    return `Replies ~${Math.ceil(n / 24)}d`;
  }
  const raw = String(responseStats?.typicalResponseLabel || "").trim();
  if (!raw || raw === "New on platform") return "";
  const match = raw.match(/(\d+)\s*(?:h|hr|hrs|hour|hours)/i);
  if (match) return `Replies < ${match[1]}h`;
  return raw;
}

function PlatformHandlePill({ platform }) {
  if (!platform) return null;
  const name = String(platform.name || "").toLowerCase();
  const cleanHandle = String(platform.handle || "").replace(/^@+/, "");

  return (
    <span className="inline-flex min-w-0 max-w-[70%] items-center gap-1.5 rounded-full border border-indigo-200/80 bg-white/80 px-3 py-1 text-xs font-medium text-slate-700 backdrop-blur-sm dark:border-indigo-300/20 dark:bg-indigo-400/10 dark:text-slate-100">
      <PlatformIcon
        name={name}
        className={cn("h-3.5 w-3.5 shrink-0", getPlatformIconColor(name))}
      />
      <span className="truncate">
        {cleanHandle ? `@${cleanHandle}` : capitalizeWords(name)}
      </span>
    </span>
  );
}

export default function CreatorCard({
  influencer: rawInfluencer,
  isSaved = false,
  onToggleSave,
  className,
}) {
  const influencer = normalizeCreator(rawInfluencer);
  if (!influencer) return null;

  const cityLabel = capitalizeWords(influencer?.location?.city || "India");
  const extraCitiesCount = Math.max(
    0,
    (influencer?.location?.serviceableCities || []).filter(
      (c) => c.toLowerCase() !== (influencer?.location?.city || "").toLowerCase()
    ).length
  );
  const topNiches = (influencer?.niches || []).slice(0, 3);
  const primaryPlatform = influencer?.platforms?.[0] || null;

  const isFastResponder =
    influencer?.responseStats?.avgResponseHours !== null &&
    influencer?.responseStats?.avgResponseHours !== undefined &&
    influencer.responseStats.avgResponseHours <= 24;
  const shortResponseLabel = isFastResponder
    ? formatShortResponseLabel(influencer?.responseStats)
    : "";

  const modes = Array.isArray(influencer?.promotionModes)
    ? influencer.promotionModes
    : [];
  const hasPhysical = modes.includes("PHYSICAL_VISIT");
  const hasOnline = modes.includes("ONLINE");

  return (
    <Link
      to={`/creators/${influencer._id}`}
      className={cn(
        "group relative flex h-full flex-col gap-4 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm transition-[transform,border-color] duration-150 hover:-translate-y-0.5 hover:border-indigo-400/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "dark:border-indigo-400/20 dark:bg-gradient-to-b dark:from-[#11152C] dark:to-[#0B0E20] dark:shadow-none dark:hover:border-indigo-400/40",
        className
      )}
    >
      {/* Top Header Row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="relative shrink-0">
            <Avatar className="h-12 w-12 ring-2 ring-indigo-500/80">
              <AvatarImage
                src={influencer?.avatarUrl || undefined}
                alt={influencer?.displayName}
              />
              <AvatarFallback className="bg-indigo-50 font-heading text-sm font-bold text-indigo-700 dark:bg-[#161B36] dark:text-white">
                {getInitials(influencer?.displayName)}
              </AvatarFallback>
            </Avatar>
            {influencer?.isVerified && (
              <span
                title="Verified creator"
                className="absolute -bottom-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white dark:ring-[#11152C]"
              >
                <BadgeCheck className="h-3.5 w-3.5" />
              </span>
            )}
          </div>

          <div className="min-w-0">
            <h3 className="truncate font-heading text-lg font-bold tracking-tight text-slate-900 transition-colors group-hover:text-indigo-700 dark:text-white dark:group-hover:text-indigo-200">
              {influencer?.displayName}
            </h3>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {cityLabel}
                {extraCitiesCount > 0 ? ` • +${extraCitiesCount} cities` : ""}
              </span>
            </p>
          </div>
        </div>

        {onToggleSave && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleSave(influencer._id);
            }}
            aria-label={isSaved ? "Remove bookmark" : "Save creator"}
            className={cn(
              "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors duration-150",
              isSaved
                ? "border-indigo-500/45 bg-indigo-500/20 text-indigo-700 dark:border-indigo-300/45 dark:bg-indigo-500/30 dark:text-white"
                : "border-indigo-200/80 bg-indigo-50/70 text-indigo-600 hover:bg-indigo-100/80 dark:border-indigo-400/25 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25"
            )}
          >
            <Bookmark
              className="h-4 w-4"
              fill={isSaved ? "currentColor" : "none"}
            />
          </button>
        )}
      </div>

      {/* Translucent Indigo-Glass TOTAL REACH Panel */}
      <div className="flex flex-col gap-3 rounded-xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/90 via-white to-slate-50 p-4 backdrop-blur-md dark:border-indigo-400/20 dark:bg-gradient-to-br dark:from-indigo-500/[0.14] dark:via-[#131836]/80 dark:to-[#0E1228]/90">
        <div className="flex items-center justify-between gap-2">
          <Radio className="h-5 w-5 shrink-0 text-amber-500 dark:text-amber-400" />
          <PlatformHandlePill platform={primaryPlatform} />
        </div>

        <div className="flex items-end justify-between gap-2">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Reach
            </p>
            <p className="font-heading text-3xl font-extrabold leading-none tracking-tight text-slate-900 tabular-nums sm:text-[34px] dark:text-cyan-50">
              {formatFollowers(influencer?.maxFollowers)}
            </p>
          </div>
          {Number(influencer?.ratingStats?.count || 0) > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/12 px-2.5 py-1 text-xs font-semibold text-amber-500 tabular-nums dark:text-amber-300">
              <Star className="h-3 w-3" fill="currentColor" />
              {Number(influencer.ratingStats.average || 0).toFixed(1)}
              <span className="text-[10px] opacity-75">
                ({influencer.ratingStats.count})
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Subtle Indigo-Tinted Niche Pills (max 3) */}
      {topNiches.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {topNiches.map((niche) => (
            <span
              key={niche}
              className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium capitalize text-indigo-700 dark:border-indigo-400/25 dark:bg-indigo-500/15 dark:text-indigo-200"
            >
              {niche}
            </span>
          ))}
        </div>
      )}

      {/* Compact Single-Line Response & Campaign Modes Row */}
      {(shortResponseLabel || hasPhysical || hasOnline) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[11px]">
          {shortResponseLabel && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-500/25 bg-emerald-500/12 px-2.5 py-1 font-medium text-emerald-700 dark:text-emerald-400">
              <Timer className="h-3 w-3 shrink-0" />
              {shortResponseLabel}
            </span>
          )}
          {hasPhysical && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-slate-600 dark:text-slate-300">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              Physical Visit
            </span>
          )}
          {hasOnline && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-slate-600 dark:text-slate-300">
              <Clapperboard className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              Online Reels
            </span>
          )}
        </div>
      )}

      {/* Frosted Indigo-Glass Bottom CTA */}
      <span className="mt-auto flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-indigo-500/30 bg-indigo-600/10 text-sm font-semibold text-indigo-700 backdrop-blur-md transition-colors duration-150 group-hover:border-indigo-500/45 group-hover:bg-indigo-600/18 dark:border-indigo-400/35 dark:bg-indigo-500/[0.22] dark:text-white dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] dark:group-hover:border-indigo-300/55 dark:group-hover:bg-indigo-500/[0.32]">
        <span>View Profile</span>
        <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
