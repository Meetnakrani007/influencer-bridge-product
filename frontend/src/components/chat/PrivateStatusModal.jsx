import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { EyeOff, Loader2 } from "lucide-react";
import {
  USER_PRIVATE_STATUS_LABELS,
  USER_PRIVATE_STATUS_OPTIONS,
} from "@/constants/enums";
import { collaborationService } from "@/services/collaboration.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function PrivateStatusModal({
  open,
  onOpenChange,
  request,
  onUpdated,
}) {
  const [status, setStatus] = useState(request?.userPrivateStatus || "NONE");
  const [note, setNote] = useState(request?.userPrivateNote || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setStatus(request?.userPrivateStatus || "NONE");
      setNote(request?.userPrivateNote || "");
    }
  }, [open, request]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!request?._id) return;

    setSaving(true);
    try {
      const payload = {
        userPrivateStatus: status === "NONE" ? null : status,
        userPrivateNote: note.trim(),
      };
      const res = await collaborationService.updatePrivateStatus(
        request._id,
        payload
      );
      toast.success("Private tracker updated");
      onUpdated?.(res?.request || { ...request, ...payload });
      onOpenChange(false);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update private status"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <EyeOff className="h-5 w-5" />
          </div>
          <DialogTitle>Private Campaign Tracker</DialogTitle>
          <DialogDescription>
            Only visible to you — influencers won&apos;t see this status or note.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium">Private Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue>
                  {status === "NONE"
                    ? "None (Clear status)"
                    : USER_PRIVATE_STATUS_LABELS[status] || "Select status"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">None (Clear status)</SelectItem>
                {USER_PRIVATE_STATUS_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="private-note" className="text-xs font-medium">
              Private Note (optional)
            </Label>
            <Textarea
              id="private-note"
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Quoted ₹12,000 for 1 reel + story, follow up Friday..."
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Private Status
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
