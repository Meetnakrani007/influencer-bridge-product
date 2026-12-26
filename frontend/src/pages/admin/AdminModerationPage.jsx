import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { RefreshCw, Search, ShieldCheck, X } from "lucide-react";
import { adminService } from "@/services/admin.service";
import { formatRelativeTime, getApiErrorMessage } from "@/utils/formatters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FadeUp } from "@/components/common/MotionPrimitives";

const ACTION_META = {
  TIMEOUT_1H: { label: "STRIKE_1_TIMEOUT", variant: "warning" },
  STRIKE_1_TIMEOUT: { label: "STRIKE_1_TIMEOUT", variant: "warning" },
  TIMEOUT_24H: { label: "STRIKE_2_TIMEOUT", variant: "warning" },
  STRIKE_2_TIMEOUT: { label: "STRIKE_2_TIMEOUT", variant: "warning" },
  PERMANENT_BAN: { label: "PERMANENT_BAN", variant: "destructive" },
  BLOCKED_PRE_SAVE: { label: "BLOCKED_PRE_SAVE", variant: "secondary" },
  PURGED_FROM_DB: { label: "PURGED_FROM_DB", variant: "destructive" },
  CHAT_SUSPENDED: { label: "CHAT_SUSPENDED", variant: "warning" },
};

const ACTION_FILTER_OPTIONS = [
  { value: "ALL", label: "All Actions" },
  { value: "TIMEOUT_1H", label: "STRIKE_1_TIMEOUT" },
  { value: "TIMEOUT_24H", label: "STRIKE_2_TIMEOUT" },
  { value: "PERMANENT_BAN", label: "PERMANENT_BAN" },
  { value: "BLOCKED_PRE_SAVE", label: "BLOCKED_PRE_SAVE" },
  { value: "PURGED_FROM_DB", label: "PURGED_FROM_DB" },
  { value: "CHAT_SUSPENDED", label: "CHAT_SUSPENDED" },
];

export default function AdminModerationPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("ALL");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminService.getModerationReports();
      setLogs(data?.moderationLogs || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load moderation logs"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (actionFilter !== "ALL") {
        const metaLabel = ACTION_META[log.action]?.label || log.action;
        if (log.action !== actionFilter && metaLabel !== actionFilter) {
          return false;
        }
      }
      if (!q) return true;
      const offenderName = String(log.offenderUserId?.name || "").toLowerCase();
      const offenderEmail = String(log.offenderUserId?.email || "").toLowerCase();
      const reason = String(log.reason || "").toLowerCase();
      const action = String(ACTION_META[log.action]?.label || log.action || "").toLowerCase();
      return (
        offenderName.includes(q) ||
        offenderEmail.includes(q) ||
        reason.includes(q) ||
        action.includes(q)
      );
    });
  }, [logs, searchQuery, actionFilter]);

  const counts = useMemo(() => {
    let timeouts = 0;
    let bans = 0;
    let blocks = 0;
    for (const log of logs) {
      if (
        ["TIMEOUT_1H", "TIMEOUT_24H", "STRIKE_1_TIMEOUT", "STRIKE_2_TIMEOUT"].includes(
          log.action
        )
      ) {
        timeouts += 1;
      } else if (log.action === "PERMANENT_BAN") {
        bans += 1;
      } else if (log.action === "BLOCKED_PRE_SAVE") {
        blocks += 1;
      }
    }
    return { timeouts, bans, blocks };
  }, [logs]);

  const activeFilterLabel =
    ACTION_FILTER_OPTIONS.find((opt) => opt.value === actionFilter)?.label ||
    "All Actions";

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <FadeUp className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Moderation Logs
          </h1>
          <p className="text-sm text-muted-foreground">
            Audit trail of automated chat blocks, 1-hour &amp; 24-hour timeouts,
            and permanent account bans.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={loadLogs}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </FadeUp>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card px-4 py-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Total Logs
          </p>
          <p className="mt-1 font-heading text-2xl font-bold text-foreground tabular-nums">
            {logs.length}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card px-4 py-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Pre-Save Blocks
          </p>
          <p className="mt-1 font-heading text-2xl font-bold text-foreground tabular-nums">
            {counts.blocks}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card px-4 py-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Timeouts Issued
          </p>
          <p className="mt-1 font-heading text-2xl font-bold text-amber-500 tabular-nums">
            {counts.timeouts}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card px-4 py-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Permanent Bans
          </p>
          <p className="mt-1 font-heading text-2xl font-bold text-destructive tabular-nums">
            {counts.bans}
          </p>
        </div>
      </div>

      {/* Search & Action Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by user name, email, or reason..."
            className="pl-9 pr-8"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="w-[210px] shrink-0">
          <Select value={actionFilter} onValueChange={setActionFilter}>
            <SelectTrigger>
              <SelectValue>{activeFilterLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {ACTION_FILTER_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Audit Log List */}
      <section className="space-y-3">
        {loading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-2xl" />
            ))}
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center space-y-2">
            <ShieldCheck className="mx-auto h-9 w-9 text-emerald-500" />
            <p className="text-sm font-medium text-foreground">
              {logs.length === 0
                ? "No moderation logs recorded yet."
                : "No logs match your search or action filter."}
            </p>
            {(searchQuery || actionFilter !== "ALL") && (
              <Button
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => {
                  setSearchQuery("");
                  setActionFilter("ALL");
                }}
              >
                Clear Filters
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border/70">
            {filteredLogs.map((log) => {
              const offender = log.offenderUserId || {};
              const meta = ACTION_META[log.action] || {
                label: log.action || "MODERATION_ACTION",
                variant: "secondary",
              };

              return (
                <div
                  key={log._id}
                  className="flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-muted/25 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={meta.variant} className="font-mono text-[10px]">
                        {meta.label}
                      </Badge>
                      <span className="font-heading text-sm font-semibold text-foreground">
                        {offender.name || "Unknown User"}
                      </span>
                      {offender.email && (
                        <span className="text-xs text-muted-foreground">
                          {offender.email}
                        </span>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-text-secondary">
                      {log.reason || "Automated moderation action"}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                    {offender.isBanned ? (
                      <Badge variant="destructive" className="text-[10px]">
                        Banned
                      </Badge>
                    ) : (
                      offender.chatTimeoutUntil &&
                      new Date(offender.chatTimeoutUntil) > new Date() && (
                        <Badge variant="warning" className="text-[10px]">
                          Timeout Active
                        </Badge>
                      )
                    )}
                    <span className="whitespace-nowrap text-[11px] tabular-nums">
                      {formatRelativeTime(log.createdAt)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
