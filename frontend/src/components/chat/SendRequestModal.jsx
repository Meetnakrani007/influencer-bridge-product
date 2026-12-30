import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Calendar, Clock, Loader2, Lock, MapPin, Send, Sparkles } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { PROMOTION_MODE_LABELS, ROLES } from "@/constants/enums";
import { collaborationService } from "@/services/collaboration.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

function getTodayLocalYYYYMMDD() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function SendRequestModal({ open, onOpenChange, influencer }) {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const defaultMode =
    influencer?.promotionModes?.[0] === "ONLINE" ? "ONLINE" : "PHYSICAL_VISIT";
  const todayStr = getTodayLocalYYYYMMDD();

  const [title, setTitle] = useState("");
  const [campaignBrief, setCampaignBrief] = useState("");
  const [promotionMode, setPromotionMode] = useState(defaultMode);
  const [budgetINR, setBudgetINR] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [expectedTime, setExpectedTime] = useState("");
  const [eventLocation, setEventLocation] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!influencer?._id) return;

    if (title.trim().length < 3) {
      toast.error("Please enter a campaign title (at least 3 characters).");
      return;
    }
    if (campaignBrief.trim().length < 10) {
      toast.error("Please describe your campaign brief (at least 10 characters).");
      return;
    }
    if (targetDate) {
      const dateMatch = targetDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const yearNum = dateMatch ? Number(dateMatch[1]) : 0;
      if (!dateMatch || yearNum < 2020 || yearNum > 2099) {
        toast.error("Please choose a valid target date with a 4-digit year (up to 2099).");
        return;
      }
      if (targetDate < getTodayLocalYYYYMMDD()) {
        toast.error("Target date cannot be in the past.");
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await collaborationService.createRequest({
        influencerId: influencer._id,
        title: title.trim(),
        campaignBrief: campaignBrief.trim(),
        promotionMode,
        ...(budgetINR ? { budgetINR: Number(budgetINR) } : {}),
        ...(targetDate ? { targetDate } : {}),
        ...(expectedTime ? { expectedTime } : {}),
        ...(eventLocation.trim() ? { eventLocation: eventLocation.trim() } : {}),
      });

      toast.success("Promotion request sent!");
      setTitle("");
      setCampaignBrief("");
      setBudgetINR("");
      setTargetDate("");
      setExpectedTime("");
      setEventLocation("");
      onOpenChange(false);

      const convId = res?.conversationId;
      if (convId && res?.isChatUnlocked) {
        navigate(`/messages/${convId}`);
      } else {
        navigate("/collaborations");
      }
    } catch (err) {
      const code = err?.response?.data?.code;
      const existingData = err?.response?.data?.data;
      toast.error(getApiErrorMessage(err, "Failed to send promotion request"));
      if (err?.response?.status === 409 && code === "ACTIVE_REQUEST_EXISTS") {
        onOpenChange(false);
        if (existingData?.conversationId) {
          navigate(`/messages/${existingData.conversationId}`);
        } else {
          navigate("/collaborations");
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
            {isAuthenticated ? (
              <Send className="h-5 w-5" />
            ) : (
              <Lock className="h-5 w-5" />
            )}
          </div>
          <DialogTitle>
            {isAuthenticated
              ? `Send Request to ${influencer?.displayName}`
              : "Sign in to contact this creator"}
          </DialogTitle>
          <DialogDescription>
            {isAuthenticated
              ? influencer?.chatSettings?.mode === "INSTANT"
                ? "Instant Chat is enabled — your conversation opens immediately."
                : "Chat unlocks as soon as the creator accepts your request."
              : "Create a free User / Promoter account to send campaign briefs and track creator replies."}
          </DialogDescription>
        </DialogHeader>

        {!isAuthenticated ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-border bg-inset p-3.5 text-xs text-muted-foreground">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
              <span>
                Free forever for business owners, brands, and event promoters.
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Button
                variant="outline"
                size="lg"
                onClick={() => {
                  onOpenChange(false);
                  navigate("/login", { state: { from: location } });
                }}
              >
                Sign In
              </Button>
              <Button
                variant="primary"
                size="lg"
                onClick={() => {
                  onOpenChange(false);
                  navigate("/register", { state: { from: location } });
                }}
              >
                Create Free Account
              </Button>
            </div>
          </div>
        ) : user?.role !== ROLES.BUSINESS ? (
          <div className="space-y-4">
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-300">
              Promotion requests can only be sent from a User / Promoter account.
              You are currently signed in as {user?.role}.
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="req-title" className="text-xs font-medium">
                Campaign Title *
              </Label>
              <Input
                id="req-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Diwali Store Launch Reel & Visit"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Promotion Mode *</Label>
                <Select value={promotionMode} onValueChange={setPromotionMode}>
                  <SelectTrigger>
                    <SelectValue>
                      {PROMOTION_MODE_LABELS[promotionMode] || "Physical Visit"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PHYSICAL_VISIT">Physical Visit</SelectItem>
                    <SelectItem value="ONLINE">Online Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="req-budget" className="text-xs font-medium">
                  Budget (₹ INR)
                </Label>
                <Input
                  id="req-budget"
                  type="number"
                  min={0}
                  value={budgetINR}
                  onChange={(e) => setBudgetINR(e.target.value)}
                  placeholder="e.g., 15000"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="req-date" className="inline-flex items-center gap-1.5 text-xs font-medium">
                  <Calendar className="h-3.5 w-3.5 text-primary" />
                  Target Date (optional)
                </Label>
                <Input
                  id="req-date"
                  type="date"
                  min={todayStr}
                  max="2099-12-31"
                  value={targetDate}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (!nextVal || /^\d{0,4}-\d{2}-\d{2}$/.test(nextVal)) {
                      const yearPart = nextVal ? Number(nextVal.split("-")[0]) : 0;
                      if (!nextVal || yearPart <= 2099) {
                        setTargetDate(nextVal);
                      }
                    }
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="req-time" className="inline-flex items-center gap-1.5 text-xs font-medium">
                  <Clock className="h-3.5 w-3.5 text-primary" />
                  Expected Time (optional)
                </Label>
                <Input
                  id="req-time"
                  type="time"
                  value={expectedTime}
                  onChange={(e) => setExpectedTime(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="req-location" className="inline-flex items-center gap-1.5 text-xs font-medium">
                <MapPin className="h-3.5 w-3.5 text-primary" />
                Location / Venue (optional)
              </Label>
              <Input
                id="req-location"
                value={eventLocation}
                onChange={(e) => setEventLocation(e.target.value)}
                maxLength={200}
                placeholder="e.g., Vesu Showroom, Surat or Online / Remote"
              />
              {promotionMode === "PHYSICAL_VISIT" && (
                <p className="text-[11px] text-muted-foreground">
                  Adding the exact store or event address helps the creator confirm travel quickly.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="req-brief" className="text-xs font-medium">
                Campaign Brief *
              </Label>
              <Textarea
                id="req-brief"
                rows={3}
                value={campaignBrief}
                onChange={(e) => setCampaignBrief(e.target.value)}
                placeholder="Describe deliverables, product details, or shoot expectations..."
                required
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
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Send Request
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
