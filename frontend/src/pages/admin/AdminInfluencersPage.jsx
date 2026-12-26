import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  BadgeCheck,
  Ban,
  CheckCircle2,
  ExternalLink,
  Plus,
  Search,
} from "lucide-react";
import { adminService } from "@/services/admin.service";
import {
  capitalizeWords,
  formatFollowers,
  formatINR,
  getApiErrorMessage,
} from "@/utils/formatters";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import AdminDirectAddModal from "@/components/admin/AdminDirectAddModal";
import { FadeUp } from "@/components/common/MotionPrimitives";

const VERIFIED_FILTER_LABELS = {
  ALL: "All Verification",
  true: "Verified Only",
  false: "Unverified Only",
};

const ACTIVE_FILTER_LABELS = {
  ALL: "All Statuses",
  true: "Active Only",
  false: "Suspended Only",
};

export default function AdminInfluencersPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cityQuery, setCityQuery] = useState("");
  const [verifiedFilter, setVerifiedFilter] = useState("ALL");
  const [activeFilter, setActiveFilter] = useState("ALL");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [suspendTarget, setSuspendTarget] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);

  const loadCreators = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminService.listInfluencers({
        page: 1,
        limit: 50,
        ...(cityQuery.trim() ? { city: cityQuery.trim().toLowerCase() } : {}),
        ...(verifiedFilter !== "ALL" ? { isVerified: verifiedFilter } : {}),
        ...(activeFilter !== "ALL" ? { isActive: activeFilter } : {}),
      });
      setItems(data?.items || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load creators"));
    } finally {
      setLoading(false);
    }
  }, [cityQuery, verifiedFilter, activeFilter]);

  useEffect(() => {
    const timer = setTimeout(loadCreators, 240);
    return () => clearTimeout(timer);
  }, [loadCreators]);

  const handleToggleStatus = async (inf, patch) => {
    setUpdatingId(inf._id);
    try {
      await adminService.updateInfluencerStatus(inf._id, patch);
      setItems((prev) =>
        prev.map((row) => (row._id === inf._id ? { ...row, ...patch } : row))
      );
      toast.success("Creator status updated");
      setSuspendTarget(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update status"));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <FadeUp className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Manage Creators
          </h1>
          <p className="text-sm text-muted-foreground">
            Verify profiles, manage suspensions, or onboard creators directly.
          </p>
        </div>

        <Button variant="primary" onClick={() => setAddModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Creator Directly
        </Button>
      </FadeUp>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={cityQuery}
            onChange={(e) => setCityQuery(e.target.value)}
            placeholder="Filter by city (e.g. Surat)"
            className="pl-9"
          />
        </div>

        <div className="w-[170px]">
          <Select value={verifiedFilter} onValueChange={setVerifiedFilter}>
            <SelectTrigger>
              <SelectValue>
                {VERIFIED_FILTER_LABELS[verifiedFilter]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Verification</SelectItem>
              <SelectItem value="true">Verified Only</SelectItem>
              <SelectItem value="false">Unverified Only</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="w-[160px]">
          <Select value={activeFilter} onValueChange={setActiveFilter}>
            <SelectTrigger>
              <SelectValue>{ACTIVE_FILTER_LABELS[activeFilter]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              <SelectItem value="true">Active Only</SelectItem>
              <SelectItem value="false">Suspended Only</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Responsive Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {loading ? (
          <div className="space-y-3 p-6">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center text-sm text-muted-foreground">
            No creators found matching these filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-inset text-[11px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Creator</th>
                  <th className="px-4 py-3 font-medium">City</th>
                  <th className="px-4 py-3 font-medium">Reach</th>
                  <th className="px-4 py-3 font-medium">From</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {items.map((inf) => (
                  <tr
                    key={inf._id}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5 font-semibold text-foreground">
                        <span>{inf.displayName}</span>
                        {inf.isVerified && (
                          <BadgeCheck className="h-3.5 w-3.5 text-emerald-500" />
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {inf.userId?.email}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-text-secondary">
                      {capitalizeWords(inf.location?.city)}
                    </td>
                    <td className="px-4 py-3.5 font-semibold tabular-nums text-foreground">
                      {formatFollowers(inf.maxFollowers)}
                    </td>
                    <td className="px-4 py-3.5 tabular-nums text-text-secondary">
                      {formatINR(inf.startingPriceINR)}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant="secondary" className="text-[10px]">
                        {inf.registrationSource === "ADMIN_DIRECT"
                          ? "Admin Direct"
                          : inf.registrationSource === "ADMIN_BULK_IMPORT"
                          ? "CSV Import"
                          : "Paid ₹999"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant={inf.isActive ? "success" : "destructive"}>
                        {inf.isActive ? "Active" : "Suspended"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {inf.registrationSource === "PAID_999" ||
                        Boolean(inf.paymentId) ? (
                          <Badge variant="success" className="text-[10px]">
                            <BadgeCheck className="h-3 w-3" />
                            Auto-Verified
                          </Badge>
                        ) : (
                          <Button
                            variant="outline"
                            size="xs"
                            disabled={updatingId === inf._id}
                            onClick={() =>
                              handleToggleStatus(inf, {
                                isVerified: !inf.isVerified,
                              })
                            }
                          >
                            <BadgeCheck className="h-3 w-3" />
                            {inf.isVerified ? "Unverify" : "Verify"}
                          </Button>
                        )}

                        {inf.isActive ? (
                          <Button
                            variant="destructive"
                            size="xs"
                            disabled={updatingId === inf._id}
                            onClick={() => setSuspendTarget(inf)}
                          >
                            <Ban className="h-3 w-3" />
                            Suspend
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="xs"
                            disabled={updatingId === inf._id}
                            onClick={() =>
                              handleToggleStatus(inf, { isActive: true })
                            }
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Activate
                          </Button>
                        )}

                        <Link
                          to={`/creators/${inf._id}`}
                          aria-label="Open public profile"
                          className="inline-flex size-7 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AdminDirectAddModal
        open={addModalOpen}
        onOpenChange={setAddModalOpen}
        onCreated={() => loadCreators()}
      />

      {/* Suspend Confirmation Dialog */}
      <Dialog
        open={Boolean(suspendTarget)}
        onOpenChange={(open) => !open && setSuspendTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Suspend {suspendTarget?.displayName}?</DialogTitle>
            <DialogDescription>
              Suspended profiles are immediately hidden from Explore and
              BridgeBot discovery. You can reactivate them anytime.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSuspendTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={updatingId === suspendTarget?._id}
              onClick={() =>
                handleToggleStatus(suspendTarget, { isActive: false })
              }
            >
              Confirm Suspend
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
