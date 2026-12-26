import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2, UserPlus } from "lucide-react";
import { adminService } from "@/services/admin.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import PhoneInput from "@/components/common/PhoneInput";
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

const PLATFORM_OPTIONS = [
  { value: "instagram", label: "Instagram" },
  { value: "youtube", label: "YouTube" },
  { value: "facebook", label: "Facebook" },
  { value: "linkedin", label: "LinkedIn" },
];

const PLATFORM_LABEL_MAP = Object.fromEntries(
  PLATFORM_OPTIONS.map((p) => [p.value, p.label])
);

export default function AdminDirectAddModal({ open, onOpenChange, onCreated }) {
  const [submitting, setSubmitting] = useState(false);
  const [tempPasswordInfo, setTempPasswordInfo] = useState(null);

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [bio, setBio] = useState("");
  const [nichesInput, setNichesInput] = useState("");
  const [platformName, setPlatformName] = useState("instagram");
  const [platformHandle, setPlatformHandle] = useState("");
  const [followers, setFollowers] = useState("");
  const [profileUrl, setProfileUrl] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [serviceableInput, setServiceableInput] = useState("");
  const [startingPriceINR, setStartingPriceINR] = useState("");
  const [promotionModes, setPromotionModes] = useState(["PHYSICAL_VISIT", "ONLINE"]);
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [businessEmail, setBusinessEmail] = useState("");
  const [instagramDmUrl, setInstagramDmUrl] = useState("");

  const resetForm = () => {
    setDisplayName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setBio("");
    setNichesInput("");
    setPlatformName("instagram");
    setPlatformHandle("");
    setFollowers("");
    setProfileUrl("");
    setCity("");
    setStateName("");
    setServiceableInput("");
    setStartingPriceINR("");
    setPromotionModes(["PHYSICAL_VISIT", "ONLINE"]);
    setWhatsappNumber("");
    setBusinessEmail("");
    setInstagramDmUrl("");
  };

  const toggleMode = (mode) => {
    setPromotionModes((prev) =>
      prev.includes(mode) ? prev.filter((m) => m !== mode) : [...prev, mode]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const niches = nichesInput
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const serviceableCities = serviceableInput
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (niches.length === 0) {
      toast.error("Add at least one niche.");
      return;
    }
    if (!whatsappNumber.trim() && !businessEmail.trim() && !instagramDmUrl.trim()) {
      toast.error("Add at least one direct contact method.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        displayName: displayName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        ...(password.trim().length >= 8 ? { password: password.trim() } : {}),
        bio: bio.trim(),
        niches,
        platforms: [
          {
            name: platformName,
            handle: platformHandle.trim(),
            followers: Math.max(0, Number(followers || 0)),
            ...(profileUrl.trim() ? { profileUrl: profileUrl.trim() } : {}),
          },
        ],
        location: {
          city: city.trim().toLowerCase(),
          state: stateName.trim().toLowerCase(),
          serviceableCities,
        },
        promotionModes: promotionModes.length > 0 ? promotionModes : ["ONLINE"],
        startingPriceINR: Math.max(0, Number(startingPriceINR || 0)),
        contact: {
          whatsappNumber: whatsappNumber.trim() || null,
          businessEmail: businessEmail.trim() || null,
          instagramDmUrl: instagramDmUrl.trim() || null,
        },
        isVerified: true,
        isActive: true,
      };

      const res = await adminService.createInfluencer(payload);
      toast.success("Creator added directly without payment!");
      onCreated?.(res?.profile);

      if (res?.temporaryPassword) {
        setTempPasswordInfo({
          email: payload.email,
          password: res.temporaryPassword,
        });
        resetForm();
      } else {
        resetForm();
        onOpenChange(false);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not add creator"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setTempPasswordInfo(null);
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <UserPlus className="h-5 w-5" />
          </div>
          <DialogTitle>Add Creator Directly (No Payment)</DialogTitle>
          <DialogDescription>
            Admin bypass onboarding creates a verified active creator immediately
            without Razorpay verification.
          </DialogDescription>
        </DialogHeader>

        {tempPasswordInfo ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-1.5 text-sm">
              <p className="font-semibold text-emerald-500 dark:text-emerald-400">
                Creator created! Save this temporary password:
              </p>
              <p className="text-xs text-foreground">
                Email: <span className="font-mono">{tempPasswordInfo.email}</span>
              </p>
              <p className="text-xs text-foreground">
                Temp Password:{" "}
                <span className="font-mono font-bold">{tempPasswordInfo.password}</span>
              </p>
            </div>
            <DialogFooter>
              <Button
                variant="primary"
                onClick={() => {
                  setTempPasswordInfo(null);
                  onOpenChange(false);
                }}
              >
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">Display Name *</Label>
                <Input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Email *</Label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="admin-inf-phone" className="text-xs">Phone *</Label>
                <PhoneInput
                  id="admin-inf-phone"
                  value={phone}
                  onChange={setPhone}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Password (optional — auto-generated)</Label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 chars or leave blank"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Bio (min 10 chars) *</Label>
              <Textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <Select value={platformName} onValueChange={setPlatformName}>
                <SelectTrigger className="text-xs">
                  <SelectValue>
                    {PLATFORM_LABEL_MAP[platformName] || "Instagram"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {PLATFORM_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                placeholder="@handle *"
                value={platformHandle}
                onChange={(e) => setPlatformHandle(e.target.value)}
                required
              />
              <Input
                type="number"
                min={0}
                placeholder="Followers *"
                value={followers}
                onChange={(e) => setFollowers(e.target.value)}
                required
              />
              <Input
                placeholder="Profile URL"
                value={profileUrl}
                onChange={(e) => setProfileUrl(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                placeholder="City *"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
              />
              <Input
                placeholder="State *"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                required
              />
              <Input
                type="number"
                min={0}
                placeholder="Starting ₹"
                value={startingPriceINR}
                onChange={(e) => setStartingPriceINR(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                placeholder="Niches (comma-separated) *"
                value={nichesInput}
                onChange={(e) => setNichesInput(e.target.value)}
                required
              />
              <Input
                placeholder="Serviceable cities (comma-separated)"
                value={serviceableInput}
                onChange={(e) => setServiceableInput(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { value: "PHYSICAL_VISIT", label: "Physical Visit" },
                { value: "ONLINE", label: "Online" },
              ].map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => toggleMode(m.value)}
                  className={cn(
                    "rounded-xl border px-3 py-1.5 text-xs font-semibold",
                    promotionModes.includes(m.value)
                      ? "border-primary bg-primary/15 text-primary dark:text-indigo-300"
                      : "border-border bg-inset text-muted-foreground"
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="admin-inf-wa" className="text-[11px] text-muted-foreground">
                  WhatsApp number
                </Label>
                <PhoneInput
                  id="admin-inf-wa"
                  value={whatsappNumber}
                  onChange={setWhatsappNumber}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="admin-inf-bemail" className="text-[11px] text-muted-foreground">
                  Business email
                </Label>
                <Input
                  id="admin-inf-bemail"
                  type="email"
                  placeholder="Business email"
                  value={businessEmail}
                  onChange={(e) => setBusinessEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="admin-inf-ig" className="text-[11px] text-muted-foreground">
                  Instagram DM URL
                </Label>
                <Input
                  id="admin-inf-ig"
                  placeholder="https://ig.me/m/..."
                  value={instagramDmUrl}
                  onChange={(e) => setInstagramDmUrl(e.target.value)}
                />
              </div>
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
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Creator
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
