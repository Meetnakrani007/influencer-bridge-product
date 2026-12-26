import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { influencerService } from "@/services/influencer.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import PhoneInput from "@/components/common/PhoneInput";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FadeUp } from "@/components/common/MotionPrimitives";

const PLATFORM_OPTIONS = [
  { value: "instagram", label: "Instagram" },
  { value: "youtube", label: "YouTube" },
  { value: "facebook", label: "Facebook" },
  { value: "linkedin", label: "LinkedIn" },
];

const PLATFORM_LABEL_MAP = Object.fromEntries(
  PLATFORM_OPTIONS.map((p) => [p.value, p.label])
);

export default function InfluencerProfileEditPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [nichesInput, setNichesInput] = useState("");
  const [platforms, setPlatforms] = useState([]);
  const [startingPriceINR, setStartingPriceINR] = useState("");
  const [promotionModes, setPromotionModes] = useState([]);
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [serviceableInput, setServiceableInput] = useState("");
  const [chatMode, setChatMode] = useState("AFTER_ACCEPT");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [businessEmail, setBusinessEmail] = useState("");
  const [instagramDmUrl, setInstagramDmUrl] = useState("");
  const [managerContact, setManagerContact] = useState("");

  useEffect(() => {
    let active = true;
    influencerService
      .getMe()
      .then((data) => {
        if (!active || !data?.profile) return;
        const p = data.profile;
        setDisplayName(p.displayName || "");
        setBio(p.bio || "");
        setAvatarUrl(p.avatarUrl || "");
        setNichesInput((p.niches || []).join(", "));
        setPlatforms(
          (p.platforms || []).map((pl) => ({
            name: pl.name || "instagram",
            handle: pl.handle || "",
            followers: String(pl.followers ?? 0),
            profileUrl: pl.profileUrl || "",
          }))
        );
        setStartingPriceINR(String(p.startingPriceINR ?? 0));
        setPromotionModes(p.promotionModes || ["PHYSICAL_VISIT"]);
        setCity(p.location?.city || "");
        setStateName(p.location?.state || "");
        setServiceableInput((p.location?.serviceableCities || []).join(", "));
        setChatMode(p.chatSettings?.mode || "AFTER_ACCEPT");
        setWhatsappNumber(p.contact?.whatsappNumber || "");
        setPhoneNumber(p.contact?.phoneNumber || "");
        setBusinessEmail(p.contact?.businessEmail || "");
        setInstagramDmUrl(p.contact?.instagramDmUrl || "");
        setManagerContact(p.contact?.managerContact || "");
      })
      .catch((err) => {
        if (!active) return;
        toast.error(getApiErrorMessage(err, "Failed to load profile"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleMode = (mode) => {
    setPromotionModes((prev) =>
      prev.includes(mode) ? prev.filter((m) => m !== mode) : [...prev, mode]
    );
  };

  const updatePlatform = (idx, field, val) => {
    setPlatforms((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row))
    );
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const niches = nichesInput
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const serviceableCities = serviceableInput
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const hasContact = [
      whatsappNumber,
      phoneNumber,
      businessEmail,
      instagramDmUrl,
      managerContact,
    ].some((v) => v.trim().length > 0);
    if (!hasContact) {
      toast.error("Keep at least one direct contact channel enabled.");
      return;
    }

    setSaving(true);
    try {
      await influencerService.updateMe({
        displayName: displayName.trim(),
        bio: bio.trim(),
        avatarUrl: avatarUrl.trim() || null,
        niches,
        platforms: platforms
          .filter((p) => p.handle.trim())
          .map((p) => ({
            name: p.name,
            handle: p.handle.trim(),
            followers: Math.max(0, Number(p.followers || 0)),
            ...(p.profileUrl.trim() ? { profileUrl: p.profileUrl.trim() } : {}),
          })),
        startingPriceINR: Math.max(0, Number(startingPriceINR || 0)),
        promotionModes,
        location: {
          city: city.trim().toLowerCase(),
          state: stateName.trim().toLowerCase(),
          serviceableCities,
        },
        chatSettings: { mode: chatMode },
        contact: {
          whatsappNumber: whatsappNumber.trim() || null,
          phoneNumber: phoneNumber.trim() || null,
          businessEmail: businessEmail.trim() || null,
          instagramDmUrl: instagramDmUrl.trim() || null,
          managerContact: managerContact.trim() || null,
        },
      });
      toast.success("Profile updated!");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not update profile"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6">
        <Skeleton className="h-10 w-60" />
        <Skeleton className="h-64 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="mx-auto max-w-4xl space-y-6 px-4 py-8 pb-24 sm:px-6">
      <FadeUp className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Edit Creator Profile
        </h1>
        <p className="text-sm text-muted-foreground">
          Changes update your public listing and BridgeBot discovery profile.
        </p>
      </FadeUp>

      {/* Basic Info & Bio */}
      <section className="space-y-4 rounded-2xl border border-border bg-card p-6">
        <h2 className="font-heading text-lg font-semibold text-foreground">
          Basic Info & Bio
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="edit-name">Display Name</Label>
            <Input
              id="edit-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-avatar">Avatar URL (optional)</Label>
            <Input
              id="edit-avatar"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="edit-bio">Bio</Label>
          <Textarea
            id="edit-bio"
            rows={4}
            maxLength={1000}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            required
          />
        </div>
      </section>

      {/* Social Platforms */}
      <section className="space-y-4 rounded-2xl border border-border bg-card p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-lg font-semibold text-foreground">
            Social Platforms
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setPlatforms((prev) => [
                ...prev,
                { name: "instagram", handle: "", followers: "0", profileUrl: "" },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Add Platform
          </Button>
        </div>

        <div className="space-y-3">
          {platforms.map((plat, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 gap-2.5 rounded-xl border border-border bg-inset p-3 sm:grid-cols-12"
            >
              <div className="sm:col-span-3">
                <Select
                  value={plat.name}
                  onValueChange={(val) => updatePlatform(idx, "name", val)}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue>
                      {PLATFORM_LABEL_MAP[plat.name] || "Instagram"}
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
              </div>
              <div className="sm:col-span-3">
                <Input
                  value={plat.handle}
                  onChange={(e) => updatePlatform(idx, "handle", e.target.value)}
                  placeholder="@handle"
                  className="h-9 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  type="number"
                  min={0}
                  value={plat.followers}
                  onChange={(e) =>
                    updatePlatform(idx, "followers", e.target.value)
                  }
                  className="h-9 text-xs tabular-nums"
                />
              </div>
              <div className="flex gap-1.5 sm:col-span-4">
                <Input
                  value={plat.profileUrl}
                  onChange={(e) =>
                    updatePlatform(idx, "profileUrl", e.target.value)
                  }
                  placeholder="https://..."
                  className="h-9 flex-1 text-xs"
                />
                {platforms.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() =>
                      setPlatforms((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing, Modes & Cities */}
      <section className="space-y-4 rounded-2xl border border-border bg-card p-6">
        <h2 className="font-heading text-lg font-semibold text-foreground">
          Pricing, Modes & Cities
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="edit-niches">Niches (comma-separated)</Label>
            <Input
              id="edit-niches"
              value={nichesInput}
              onChange={(e) => setNichesInput(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-price">Starting Price (₹)</Label>
            <Input
              id="edit-price"
              type="number"
              min={0}
              value={startingPriceINR}
              onChange={(e) => setStartingPriceINR(e.target.value)}
              className="tabular-nums"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-city">Primary City</Label>
            <Input
              id="edit-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-state">State</Label>
            <Input
              id="edit-state"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="edit-serviceable">
            Serviceable Cities (comma-separated)
          </Label>
          <Input
            id="edit-serviceable"
            value={serviceableInput}
            onChange={(e) => setServiceableInput(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label>Promotion Modes</Label>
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
                  "rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors",
                  promotionModes.includes(m.value)
                    ? "border-primary bg-primary/15 text-primary dark:text-indigo-300"
                    : "border-border bg-inset text-muted-foreground"
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Direct Reachout & Chat Policy */}
      <section className="space-y-4 rounded-2xl border border-border bg-card p-6">
        <h2 className="font-heading text-lg font-semibold text-foreground">
          Direct Reachout & Chat Policy
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="edit-wa">WhatsApp Number</Label>
            <PhoneInput
              id="edit-wa"
              value={whatsappNumber}
              onChange={setWhatsappNumber}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-phone">Phone Number</Label>
            <PhoneInput
              id="edit-phone"
              value={phoneNumber}
              onChange={setPhoneNumber}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Business Email</Label>
            <Input
              type="email"
              value={businessEmail}
              onChange={(e) => setBusinessEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Instagram DM URL</Label>
            <Input
              value={instagramDmUrl}
              onChange={(e) => setInstagramDmUrl(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Manager Contact</Label>
            <Input
              value={managerContact}
              onChange={(e) => setManagerContact(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Chat Unlock Policy</Label>
            <Select value={chatMode} onValueChange={setChatMode}>
              <SelectTrigger>
                <SelectValue>
                  {chatMode === "INSTANT"
                    ? "Instant Chat"
                    : "Unlocks after I accept"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="AFTER_ACCEPT">
                  Unlocks after I accept
                </SelectItem>
                <SelectItem value="INSTANT">Instant Chat</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      {/* Sticky Save Bar */}
      <div className="sticky bottom-4 z-10 flex items-center justify-end gap-3 rounded-2xl border border-border bg-card/90 p-3.5 shadow-xl backdrop-blur-xl">
        <Button type="submit" variant="primary" size="lg" disabled={saving}>
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              Save Changes
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
