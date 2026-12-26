import { RotateCcw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SORT_OPTIONS } from "@/constants/enums";

export default function FilterBar({ filters, onChange, onClear, disabled }) {
  const hasActiveFilters = Boolean(
    filters.city ||
      filters.niche ||
      filters.promotionMode ||
      filters.maxPriceINR ||
      filters.minFollowers ||
      filters.verifiedOnly ||
      filters.fastRespondersOnly ||
      (filters.sortBy && filters.sortBy !== "followers_desc")
  );

  return (
    <div className="rounded-xl border border-border bg-white p-3.5 shadow-2xs space-y-3">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <Input
          placeholder="City (e.g. Surat)"
          value={filters.city || ""}
          disabled={disabled}
          onChange={(e) => onChange({ city: e.target.value })}
          className="h-9 text-xs"
        />

        <Input
          placeholder="Niche (e.g. fashion)"
          value={filters.niche || ""}
          disabled={disabled}
          onChange={(e) => onChange({ niche: e.target.value })}
          className="h-9 text-xs"
        />

        <Select
          value={filters.promotionMode || "ALL"}
          disabled={disabled}
          onValueChange={(val) =>
            onChange({ promotionMode: val === "ALL" ? "" : val })
          }
        >
          <SelectTrigger className="h-9 text-xs">
            <SelectValue placeholder="Mode" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All Modes</SelectItem>
            <SelectItem value="PHYSICAL_VISIT">Physical Visit</SelectItem>
            <SelectItem value="ONLINE">Online</SelectItem>
          </SelectContent>
        </Select>

        <Input
          type="number"
          min={0}
          placeholder="Max Budget (₹)"
          value={filters.maxPriceINR || ""}
          disabled={disabled}
          onChange={(e) => onChange({ maxPriceINR: e.target.value })}
          className="h-9 text-xs tabular-nums"
        />

        <Input
          type="number"
          min={0}
          placeholder="Min Followers"
          value={filters.minFollowers || ""}
          disabled={disabled}
          onChange={(e) => onChange({ minFollowers: e.target.value })}
          className="h-9 text-xs tabular-nums"
        />

        <Select
          value={filters.sortBy || "followers_desc"}
          disabled={disabled}
          onValueChange={(val) => onChange({ sortBy: val })}
        >
          <SelectTrigger className="h-9 text-xs">
            <SelectValue placeholder="Sort by" />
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

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-border/60">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-2">
            <Switch
              id="verified-only"
              checked={Boolean(filters.verifiedOnly)}
              disabled={disabled}
              onCheckedChange={(checked) =>
                onChange({ verifiedOnly: checked ? "true" : "" })
              }
            />
            <Label htmlFor="verified-only" className="text-xs cursor-pointer">
              Verified Only
            </Label>
          </div>

          <div className="flex items-center gap-2">
            <Switch
              id="fast-responders"
              checked={Boolean(filters.fastRespondersOnly)}
              disabled={disabled}
              onCheckedChange={(checked) =>
                onChange({ fastRespondersOnly: checked ? "true" : "" })
              }
            />
            <Label htmlFor="fast-responders" className="text-xs cursor-pointer">
              Responds ≤ 24h
            </Label>
          </div>
        </div>

        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClear}
            className="h-7 px-2.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="mr-1.5 h-3 w-3" />
            Clear Filters
          </Button>
        )}
      </div>
    </div>
  );
}
