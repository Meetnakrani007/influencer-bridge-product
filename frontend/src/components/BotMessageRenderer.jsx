import { useState } from "react";
import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowUpRight,
  BadgeCheck,
  Check,
  ChevronDown,
  Copy,
  MapPin,
  ShieldCheck,
  Star,
} from "lucide-react";
import CreatorCard from "@/components/cards/CreatorCard";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { normalizeCreator } from "@/utils/normalizeCreator";
import {
  capitalizeWords,
  formatFollowers,
  getInitials,
} from "@/utils/formatters";

const SCOPE_BADGE_MAP = {
  admin_hidden: {
    label: "Admin Audit",
    cls: "border-amber-500/35 bg-amber-500/15 text-amber-700 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-300",
  },
  admin_guide: {
    label: "Admin Audit",
    cls: "border-amber-500/35 bg-amber-500/15 text-amber-700 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-300",
  },
  influencer_private: {
    label: "Creator Insights",
    cls: "border-violet-500/35 bg-violet-500/15 text-violet-700 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-300",
  },
  influencer_guide: {
    label: "Creator Insights",
    cls: "border-violet-500/35 bg-violet-500/15 text-violet-700 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-300",
  },
  public_creator: {
    label: "Verified Directory",
    cls: "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  business_private: {
    label: "Platform Policy",
    cls: "border-slate-300 bg-slate-100 text-slate-700 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-300",
  },
  business_guide: {
    label: "Platform Policy",
    cls: "border-slate-300 bg-slate-100 text-slate-700 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-300",
  },
  public_guide: {
    label: "Platform Policy",
    cls: "border-slate-300 bg-slate-100 text-slate-700 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-300",
  },
};

function getScopeBadge(src) {
  if (src?.visibilityScope && SCOPE_BADGE_MAP[src.visibilityScope]) {
    return SCOPE_BADGE_MAP[src.visibilityScope];
  }
  if (src?.category === "admin_hidden_log") return SCOPE_BADGE_MAP.admin_hidden;
  if (src?.category === "creator_profile") return SCOPE_BADGE_MAP.public_creator;
  if (src?.category === "insights_summary" || src?.category === "subscription") {
    return SCOPE_BADGE_MAP.influencer_private;
  }
  return {
    label: "Platform Policy",
    cls: "border-slate-300 bg-slate-100 text-slate-700 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-300",
  };
}

function cleanSourceTitle(title) {
  return String(title || "")
    .replace(/^\s*\[ADMIN HIDDEN\]\s*/i, "")
    .trim();
}

function CompactCreatorCard({ creator: rawCreator, onClick }) {
  const inf = normalizeCreator(rawCreator);
  if (!inf) return null;
  const cityLabel = capitalizeWords(inf?.location?.city || "India");
  const niches = (inf?.niches || []).slice(0, 2);
  const modes = Array.isArray(inf?.promotionModes) ? inf.promotionModes : [];
  const hasPhysical = modes.includes("PHYSICAL_VISIT");
  const hasOnline = modes.includes("ONLINE");
  const ratingCount = Number(inf?.ratingStats?.count || 0);
  const ratingAvg = Number(inf?.ratingStats?.average || 0);

  return (
    <Link
      to={`/creators/${inf._id}`}
      onClick={onClick}
      className="group block rounded-xl border border-slate-200/90 bg-white p-3 transition-colors duration-150 hover:border-indigo-400/50 hover:bg-indigo-50/40 dark:border-indigo-400/20 dark:bg-gradient-to-b dark:from-[#12172F] dark:to-[#0C1022] dark:hover:border-indigo-400/45"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="relative shrink-0">
            <Avatar className="h-9 w-9 ring-1 ring-indigo-500/70">
              <AvatarImage src={inf.avatarUrl || undefined} alt={inf.displayName} />
              <AvatarFallback className="bg-indigo-50 font-heading text-[11px] font-bold text-indigo-700 dark:bg-[#19203E] dark:text-white">
                {getInitials(inf.displayName)}
              </AvatarFallback>
            </Avatar>
            {inf.isVerified && (
              <span
                title="Verified creator"
                className="absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white dark:ring-[#12172F]"
              >
                <BadgeCheck className="h-2.5 w-2.5" />
              </span>
            )}
          </div>

          <div className="min-w-0">
            <p className="truncate font-heading text-xs font-bold text-slate-900 group-hover:text-indigo-700 dark:text-white dark:group-hover:text-indigo-200">
              {inf.displayName}
            </p>
            <p className="mt-0.5 flex items-center gap-1 truncate text-[10.5px] text-slate-500 dark:text-slate-400">
              <MapPin className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{cityLabel}</span>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-0.5 tabular-nums">
          <span className="text-[11px] font-bold text-slate-900 dark:text-cyan-50">
            {formatFollowers(inf.maxFollowers)}
          </span>
          {ratingCount > 0 ? (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-300">
              <Star className="h-2.5 w-2.5" fill="currentColor" />
              {ratingAvg.toFixed(1)}
              <span className="opacity-70">({ratingCount})</span>
            </span>
          ) : (
            <span className="text-[10px] text-slate-400">Verified</span>
          )}
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap gap-1">
          {niches.map((niche) => (
            <span
              key={niche}
              className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-medium capitalize text-indigo-700 dark:border-indigo-400/25 dark:bg-indigo-500/15 dark:text-indigo-200"
            >
              {niche}
            </span>
          ))}
          {hasPhysical && (
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
              In-Person
            </span>
          )}
          {hasOnline && (
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
              Online
            </span>
          )}
        </div>
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-indigo-400" />
      </div>
    </Link>
  );
}

export default function BotMessageRenderer({
  text = "",
  sources = [],
  creators = [],
  savedIds,
  onToggleSave,
  onCreatorClick,
  widget = false,
}) {
  const [copied, setCopied] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);

  const safeCreators = Array.isArray(creators) ? creators.filter(Boolean) : [];
  const trimmed = String(text || "").trim();
  const lineCount = trimmed
    ? trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0).length
    : 0;
  const hasStructuredBlock =
    /(\|.+\||\n\s*[-*]\s+|\n\s*\d+\.\s+|\n\s*#{1,3}\s+|```|\n\s*>)/.test(
      trimmed
    );
  const isCompact =
    safeCreators.length === 0 &&
    sources.length === 0 &&
    !hasStructuredBlock &&
    lineCount <= 2 &&
    trimmed.length <= 260;

  if (safeCreators.length > 0) {
    const [introLine, ...extraLines] = trimmed.split(/\n\n+/);
    const noteText = extraLines.join("\n").replace(/^-\s*_?|_\s*$/g, "").trim();

    return (
      <div className={widget ? "w-full space-y-2.5" : "w-full max-w-4xl space-y-3"}>
        {introLine && (
          <div
            className={`w-fit max-w-full rounded-2xl rounded-bl-sm border border-slate-200/90 bg-white text-slate-800 shadow-sm dark:border-white/[0.09] dark:bg-[#0F1422] dark:text-slate-100 dark:shadow-none ${
              widget
                ? "px-3.5 py-2 text-[12.5px] font-medium leading-5"
                : "px-4 py-2.5 text-sm font-medium leading-6"
            }`}
          >
            {introLine}
          </div>
        )}

        {widget ? (
          <div className="space-y-2">
            {safeCreators.map((creator, idx) => (
              <CompactCreatorCard
                key={creator._id || creator.id || idx}
                creator={creator}
                onClick={onCreatorClick}
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {safeCreators.map((rawCreator, idx) => {
              const id = String(rawCreator?._id || rawCreator?.id || "");
              return (
                <CreatorCard
                  key={id || idx}
                  influencer={rawCreator}
                  isSaved={Boolean(id && savedIds?.has(id))}
                  onToggleSave={onToggleSave}
                />
              );
            })}
          </div>
        )}

        {noteText && (
          <p className="px-1 text-xs italic text-slate-500 dark:text-slate-400">
            {noteText}
          </p>
        )}

        {sources.length > 0 && (
          <div className="pt-0.5">
            <button
              type="button"
              onClick={() => setSourcesOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-indigo-300 dark:hover:border-indigo-400/35 dark:hover:bg-indigo-500/12"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Sources ({sources.length})</span>
              <ChevronDown
                className={`h-3 w-3 transition-transform ${sourcesOpen ? "rotate-180" : ""}`}
              />
            </button>

            {sourcesOpen && (
              <div className="mt-2 flex flex-wrap gap-2">
                {sources.map((src, idx) => {
                  const badge = getScopeBadge(src);
                  return (
                    <span
                      key={src.chunkKey || `${src.title}-${idx}`}
                      className="inline-flex max-w-full items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
                    >
                      <span className="max-w-[220px] truncate font-medium">
                        {cleanSourceTitle(src.title)}
                      </span>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (isCompact) {
    return (
      <div
        className={`w-fit max-w-full rounded-2xl rounded-bl-sm border border-slate-200/90 bg-white text-slate-700 shadow-sm dark:border-white/[0.09] dark:bg-[#0F1422] dark:text-slate-200 dark:shadow-none ${
          widget
            ? "px-3.5 py-2.5 text-[13px] leading-5"
            : "max-w-2xl px-4 py-3 text-[14.5px] leading-6"
        }`}
      >
        <p className="whitespace-pre-line">{trimmed}</p>
      </div>
    );
  }

  return (
    <div
      className={`relative min-w-0 w-full space-y-3 rounded-2xl rounded-bl-sm border border-slate-200/90 bg-white text-slate-700 shadow-sm dark:border-white/[0.09] dark:bg-[#0F1422] dark:text-slate-200 dark:shadow-none ${
        widget
          ? "p-3.5 text-[12.5px] leading-5.5"
          : "max-w-3xl p-5 text-[14.5px] leading-7 sm:p-6"
      }`}
    >
      {/* Top-Right Floating Copy Button */}
      <button
        type="button"
        onClick={handleCopy}
        aria-label={copied ? "Copied response" : "Copy response"}
        className="absolute right-4 top-4 z-10 inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400 dark:hover:border-white/20 dark:hover:bg-white/[0.08] dark:hover:text-white"
      >
        {copied ? (
          <>
            <Check className="h-3 w-3 text-emerald-500 dark:text-emerald-400" />
            <span className="text-emerald-600 dark:text-emerald-300">Copied</span>
          </>
        ) : (
          <>
            <Copy className="h-3 w-3" />
            <span>Copy</span>
          </>
        )}
      </button>

      {/* Rendered Markdown Body */}
      <div className="space-y-2.5 [&>*:first-child]:pr-16">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h1: ({ children }) => (
              <h2 className="font-heading text-base font-bold tracking-tight text-slate-900 dark:text-white">
                {children}
              </h2>
            ),
            h2: ({ children }) => (
              <h2 className="font-heading text-[15px] font-bold tracking-tight text-slate-900 pt-1 dark:text-white">
                {children}
              </h2>
            ),
            h3: ({ children }) => (
              <h3 className="font-heading text-[14px] font-semibold text-slate-900 pt-1 dark:text-indigo-100">
                {children}
              </h3>
            ),
            p: ({ children }) => (
              <p
                className={
                  widget
                    ? "text-[12.5px] leading-5 text-slate-700 dark:text-slate-200"
                    : "text-[14.5px] leading-7 text-slate-700 dark:text-slate-200"
                }
              >
                {children}
              </p>
            ),
            strong: ({ children }) => (
              <strong className="font-semibold text-slate-950 dark:text-white">
                {children}
              </strong>
            ),
            em: ({ children }) => (
              <em className="italic text-slate-600 dark:text-slate-300">
                {children}
              </em>
            ),
            ul: ({ children }) => (
              <ul
                className={`list-disc pl-5 marker:text-indigo-500 dark:marker:text-indigo-400 ${
                  widget ? "space-y-1.5" : "space-y-2"
                }`}
              >
                {children}
              </ul>
            ),
            ol: ({ children }) => (
              <ol
                className={`list-decimal pl-5 marker:font-semibold marker:text-indigo-500 dark:marker:text-indigo-400 ${
                  widget ? "space-y-1.5" : "space-y-2"
                }`}
              >
                {children}
              </ol>
            ),
            li: ({ children }) => (
              <li
                className={
                  widget
                    ? "pl-0.5 text-[12.5px] leading-5 text-slate-700 dark:text-slate-200"
                    : "pl-1 text-[14.5px] leading-7 text-slate-700 dark:text-slate-200"
                }
              >
                {children}
              </li>
            ),
            code: ({ className, children, ...props }) => {
              const isBlock = /language-/.test(className || "");
              return isBlock ? (
                <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 p-3.5 font-mono text-xs text-slate-100 dark:border-white/10 dark:bg-slate-950/70">
                  <code className={className} {...props}>
                    {children}
                  </code>
                </pre>
              ) : (
                <code
                  className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[12.5px] text-indigo-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-indigo-200"
                  {...props}
                >
                  {children}
                </code>
              );
            },
            blockquote: ({ children }) => (
              <blockquote className="rounded-r-xl border-l-2 border-indigo-500 bg-indigo-50/70 px-4 py-2.5 text-[13.5px] leading-6 text-slate-700 dark:border-indigo-400 dark:bg-indigo-500/[0.08] dark:text-indigo-100/90">
                {children}
              </blockquote>
            ),
            a: ({ href, children }) => (
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-indigo-600 underline decoration-indigo-400/50 underline-offset-2 hover:text-indigo-500 dark:text-indigo-300 dark:hover:text-indigo-200"
              >
                {children}
              </a>
            ),
            table: ({ children }) => (
              <div className="my-2.5 w-full overflow-x-auto rounded-xl border border-slate-200 bg-slate-50/80 dark:border-white/10 dark:bg-slate-950/50">
                <table
                  className={`w-full border-collapse text-left ${
                    widget
                      ? "min-w-[440px] text-[11.5px]"
                      : "min-w-[540px] text-xs sm:text-[13px]"
                  }`}
                >
                  {children}
                </table>
              </div>
            ),
            thead: ({ children }) => (
              <thead className="border-b border-slate-200 bg-slate-100/90 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-400">
                {children}
              </thead>
            ),
            tbody: ({ children }) => (
              <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                {children}
              </tbody>
            ),
            tr: ({ children }) => (
              <tr className="transition-colors hover:bg-slate-100/70 dark:hover:bg-white/[0.025]">
                {children}
              </tr>
            ),
            th: ({ style, children }) => (
              <th
                style={style}
                className="whitespace-nowrap px-3.5 py-2.5 font-semibold"
              >
                {children}
              </th>
            ),
            td: ({ style, children }) => (
              <td
                style={style}
                className="whitespace-nowrap px-3.5 py-2.5 tabular-nums text-slate-700 dark:text-slate-200"
              >
                {children}
              </td>
            ),
          }}
        >
          {text}
        </ReactMarkdown>
      </div>

      {/* Collapsible Sources Accordion */}
      {sources.length > 0 && (
        <div className="border-t border-slate-200/80 pt-3 dark:border-white/[0.07]">
          <button
            type="button"
            onClick={() => setSourcesOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-indigo-300 dark:hover:border-indigo-400/35 dark:hover:bg-indigo-500/12"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Sources ({sources.length})</span>
            <ChevronDown
              className={`h-3 w-3 transition-transform ${sourcesOpen ? "rotate-180" : ""}`}
            />
          </button>

          {sourcesOpen && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {sources.map((src, idx) => {
                const badge = getScopeBadge(src);
                return (
                  <span
                    key={src.chunkKey || `${src.title}-${idx}`}
                    className="inline-flex max-w-full items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
                  >
                    <span className="max-w-[220px] truncate font-medium">
                      {cleanSourceTitle(src.title)}
                    </span>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
