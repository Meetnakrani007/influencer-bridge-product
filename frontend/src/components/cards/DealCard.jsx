import { Link } from "react-router-dom";
import {
  Calendar,
  Eye,
  EyeOff,
  MapPin,
  Video,
  Wallet,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatINR, getInitials } from "@/utils/formatters";
import { cn } from "@/lib/utils";

export const DEAL_PRIMARY_GLASS_BTN =
  "flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-900/8 px-3 text-sm font-semibold text-slate-900 backdrop-blur-md transition-colors duration-150 hover:bg-slate-900/14 disabled:cursor-not-allowed disabled:opacity-55 dark:border-white/15 dark:bg-gradient-to-b dark:from-slate-700/45 dark:to-slate-800/55 dark:text-white dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] dark:hover:border-white/25 dark:hover:from-slate-600/55 dark:hover:to-slate-700/65";

export const DEAL_SECONDARY_GLASS_BTN =
  "flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-700 backdrop-blur-md transition-colors duration-150 hover:border-slate-300 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-55 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:border-white/20 dark:hover:bg-white/[0.08]";

export const DEAL_DESTRUCTIVE_GLASS_BTN =
  "flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-rose-300/60 bg-rose-50 px-3 text-sm font-medium text-rose-700 backdrop-blur-md transition-colors duration-150 hover:border-rose-400/80 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-55 dark:border-rose-400/25 dark:bg-rose-500/[0.10] dark:text-rose-200 dark:hover:border-rose-400/45 dark:hover:bg-rose-500/[0.18]";

export const DEAL_MUTED_GLASS_BTN =
  "flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-3 text-sm font-medium text-slate-500 cursor-default dark:border-white/10 dark:bg-white/[0.025] dark:text-slate-400";

const STATUS_PILL_MAP = {
  ACCEPTED: {
    pill: "border-emerald-500/25 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
    dot: "bg-emerald-500 dark:bg-emerald-400",
    defaultLabel: "Accepted",
  },
  IN_DISCUSSION: {
    pill: "border-amber-500/25 bg-amber-500/12 text-amber-700 dark:text-amber-300",
    dot: "bg-amber-500 dark:bg-amber-400",
    defaultLabel: "In Discussion",
  },
  REQUESTED: {
    pill: "border-amber-500/25 bg-amber-500/12 text-amber-700 dark:text-amber-300",
    dot: "bg-amber-500 dark:bg-amber-400",
    defaultLabel: "New",
  },
  VIEWED: {
    pill: "border-amber-500/25 bg-amber-500/12 text-amber-700 dark:text-amber-300",
    dot: "bg-amber-500 dark:bg-amber-400",
    defaultLabel: "Viewed",
  },
  COMPLETED: {
    pill: "border-teal-500/25 bg-teal-500/12 text-teal-700 dark:text-teal-300",
    dot: "bg-teal-500 dark:bg-teal-400",
    defaultLabel: "Completed",
  },
  REJECTED: {
    pill: "border-rose-500/25 bg-rose-500/12 text-rose-700 dark:text-rose-300",
    dot: "bg-rose-500 dark:bg-rose-400",
    defaultLabel: "Declined",
  },
  DECLINED: {
    pill: "border-rose-500/25 bg-rose-500/12 text-rose-700 dark:text-rose-300",
    dot: "bg-rose-500 dark:bg-rose-400",
    defaultLabel: "Declined",
  },
  ARCHIVED: {
    pill: "border-slate-400/25 bg-slate-500/12 text-slate-600 dark:text-slate-300",
    dot: "bg-slate-400",
    defaultLabel: "Closed",
  },
  CLOSED: {
    pill: "border-slate-400/25 bg-slate-500/12 text-slate-600 dark:text-slate-300",
    dot: "bg-slate-400",
    defaultLabel: "Closed",
  },
  NO_LONGER_INTERESTED: {
    pill: "border-rose-500/25 bg-rose-500/12 text-rose-700 dark:text-rose-300",
    dot: "bg-rose-500 dark:bg-rose-400",
    defaultLabel: "No Longer Interested",
  },
  NOT_AVAILABLE: {
    pill: "border-rose-500/25 bg-rose-500/12 text-rose-700 dark:text-rose-300",
    dot: "bg-rose-500 dark:bg-rose-400",
    defaultLabel: "Not Available",
  },
  BOOKED: {
    pill: "border-emerald-500/25 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
    dot: "bg-emerald-500 dark:bg-emerald-400",
    defaultLabel: "Booked",
  },
  IN_TALKS: {
    pill: "border-indigo-500/25 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300",
    dot: "bg-indigo-500 dark:bg-indigo-400",
    defaultLabel: "In Talks",
  },
  QUOTE_RECEIVED: {
    pill: "border-indigo-500/25 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300",
    dot: "bg-indigo-500 dark:bg-indigo-400",
    defaultLabel: "Quote Received",
  },
};

export function formatTime12Hour(rawTime) {
  const clean = String(rawTime || "").trim();
  if (!clean) return "";
  if (/[ap]m/i.test(clean)) return clean.toUpperCase();
  const match = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return clean;
  const hour24 = Number(match[1]);
  const minute = match[2];
  if (Number.isNaN(hour24) || hour24 < 0 || hour24 > 23) return clean;
  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 || 12;
  return `${String(hour12).padStart(2, "0")}:${minute} ${period}`;
}

export function formatScheduleLabel(targetDate, expectedTime) {
  const datePart = (() => {
    if (!targetDate) return "";
    const d = new Date(targetDate);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  })();
  const timePart = formatTime12Hour(expectedTime);

  if (datePart && timePart) return `${datePart} • ${timePart}`;
  return datePart || timePart || "";
}

function getModeMeta(mode) {
  const upper = String(mode || "").toUpperCase();
  if (upper === "PHYSICAL_VISIT") {
    return { label: "Physical Visit", Icon: MapPin };
  }
  if (upper === "BOTH") {
    return { label: "Physical + Online", Icon: MapPin };
  }
  return { label: "Online Only", Icon: Video };
}

export default function DealCard({
  title,
  subtitle,
  avatarName,
  avatarUrl,
  avatarLinkTo,
  status,
  statusLabel,
  budgetINR,
  promotionMode,
  targetDate,
  expectedTime,
  eventLocation,
  brief,
  onViewBrief,
  privateMeta,
  actions,
  className,
}) {
  const upperStatus = String(status || "").toUpperCase();
  const pillMeta = STATUS_PILL_MAP[upperStatus] || STATUS_PILL_MAP.REQUESTED;
  const modeMeta = getModeMeta(promotionMode);
  const ModeIcon = modeMeta.Icon;
  const scheduleLabel = formatScheduleLabel(targetDate, expectedTime);
  const hasBudget =
    budgetINR !== null &&
    budgetINR !== undefined &&
    Number(budgetINR) > 0;

  const avatarEl = (
    <Avatar className="h-11 w-11 shrink-0 ring-1 ring-slate-200 dark:ring-white/15">
      <AvatarImage src={avatarUrl || undefined} alt={avatarName} />
      <AvatarFallback className="bg-slate-100 font-heading text-sm font-bold text-slate-900 dark:bg-[#161C2E] dark:text-white">
        {getInitials(avatarName)}
      </AvatarFallback>
    </Avatar>
  );

  return (
    <div
      className={cn(
        "relative flex h-full flex-col gap-4 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm transition-[transform,border-color] duration-150 hover:-translate-y-0.5 hover:border-slate-300",
        "dark:border-white/[0.08] dark:bg-[#111626] dark:shadow-none dark:hover:border-white/20",
        className
      )}
    >
      {/* Top Header Row */}
      <div className="flex items-start gap-3">
        {avatarLinkTo ? (
          <Link to={avatarLinkTo} className="shrink-0">
            {avatarEl}
          </Link>
        ) : (
          avatarEl
        )}

        <div className="min-w-0 flex-1">
          <h3 className="truncate font-heading text-base font-bold tracking-tight text-slate-900 sm:text-lg dark:text-white">
            {title}
          </h3>
          {subtitle && (
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {subtitle}
            </p>
          )}
        </div>

        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
            pillMeta.pill
          )}
        >
          <span className={cn("h-1.5 w-1.5 rounded-full", pillMeta.dot)} />
          {statusLabel || pillMeta.defaultLabel}
        </span>
      </div>

      {/* Deep Obsidian Recessed Deal Overview Panel (Zero Blue Fill) */}
      <div className="flex flex-col justify-between gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50 p-4 sm:flex-row sm:items-center dark:border-white/[0.07] dark:bg-[#090C15]">
        {/* Left: Budget Spotlight */}
        <div className="min-w-0">
          <Wallet className="mb-1.5 h-4 w-4 text-amber-500 dark:text-amber-400" />
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Campaign Budget
          </p>
          <p className="mt-1 font-heading text-2xl font-extrabold leading-none tracking-tight text-emerald-700 tabular-nums sm:text-[28px] dark:text-emerald-300">
            {hasBudget ? formatINR(budgetINR) : "Flexible"}
          </p>
        </div>

        {/* Right: Mode, Schedule & Venue */}
        <div className="flex flex-col gap-2 sm:items-end">
          <span className="inline-flex self-start items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 sm:self-end dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200">
            <ModeIcon className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-300" />
            {modeMeta.label}
          </span>

          {scheduleLabel && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="tabular-nums">{scheduleLabel}</span>
            </span>
          )}

          {eventLocation && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="max-w-[200px] truncate">{eventLocation}</span>
            </span>
          )}
        </div>
      </div>

      {/* Brief Preview Row */}
      <div className="flex items-center justify-between gap-3">
        <p className="flex-1 truncate text-sm text-slate-600 dark:text-slate-300">
          {brief || "No campaign brief provided."}
        </p>
        {onViewBrief && (
          <button
            type="button"
            onClick={onViewBrief}
            className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-slate-600 transition hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <Eye className="h-3.5 w-3.5" />
            View Brief
          </button>
        )}
      </div>

      {/* Optional Private Tracker Note (Business side only) */}
      {(privateMeta?.label || privateMeta?.note) && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 space-y-0.5 dark:border-white/[0.08] dark:bg-white/[0.03]">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
            <EyeOff className="h-3 w-3 shrink-0 text-slate-400" />
            <span>
              Private{privateMeta.label ? `: ${privateMeta.label}` : " Note"}
            </span>
          </div>
          {privateMeta.note && (
            <p className="line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
              {privateMeta.note}
            </p>
          )}
        </div>
      )}

      {/* Bottom Action Row */}
      {actions && (
        <div className="mt-auto border-t border-slate-200/80 pt-3.5 dark:border-white/[0.08]">
          {actions}
        </div>
      )}
    </div>
  );
}
