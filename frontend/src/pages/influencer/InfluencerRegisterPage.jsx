import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import toast from "react-hot-toast";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { getHomePathForUser, useAuth } from "@/context/AuthContext";
import GoogleAuthButton from "@/components/auth/GoogleAuthButton";
import { paymentService } from "@/services/payment.service";
import { loadRazorpay } from "@/utils/loadRazorpay";
import { getApiErrorMessage } from "@/utils/formatters";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import PhoneInput from "@/components/common/PhoneInput";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const STEPS = [
  { num: 1, title: "Account & Bio" },
  { num: 2, title: "Social & Niches" },
  { num: 3, title: "Location & ₹999/mo" },
];

function RequiredStar() {
  return (
    <span className="ml-1 text-red-500" aria-hidden="true">
      *
    </span>
  );
}

const PLATFORM_OPTIONS = [
  { value: "instagram", label: "Instagram" },
  { value: "youtube", label: "YouTube" },
  { value: "facebook", label: "Facebook" },
  { value: "linkedin", label: "LinkedIn" },
];

const PLATFORM_LABEL_MAP = Object.fromEntries(
  PLATFORM_OPTIONS.map((p) => [p.value, p.label])
);

const EMPTY_PLATFORM = { name: "instagram", handle: "", followers: "", profileUrl: "" };

export default function InfluencerRegisterPage() {
  const { setSession } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [errorMsg, setErrorMsg] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [paying, setPaying] = useState(false);
  const [completed, setCompleted] = useState(false);

  // Step 1: Account & Identity
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");

  // Step 2: Social Reach & Niches
  const [platforms, setPlatforms] = useState([{ ...EMPTY_PLATFORM }]);
  const [nichesInput, setNichesInput] = useState("");
  const [promotionModes, setPromotionModes] = useState(["PHYSICAL_VISIT", "ONLINE"]);
  const [chatMode, setChatMode] = useState("AFTER_ACCEPT");

  // Step 3: Location & Contacts
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [serviceableInput, setServiceableInput] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [businessEmail, setBusinessEmail] = useState("");
  const [instagramDmUrl, setInstagramDmUrl] = useState("");
  const [managerContact, setManagerContact] = useState("");

  const togglePromotionMode = (mode) => {
    setPromotionModes((prev) =>
      prev.includes(mode) ? prev.filter((m) => m !== mode) : [...prev, mode]
    );
  };

  const updatePlatform = (index, field, value) => {
    setPlatforms((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  };

  const addPlatform = () => {
    setPlatforms((prev) => [...prev, { ...EMPTY_PLATFORM }]);
  };

  const removePlatform = (index) => {
    setPlatforms((prev) => prev.filter((_, i) => i !== index));
  };

  const validateStep1 = () => {
    if (name.trim().length < 2) return "Full name must be at least 2 characters.";
    if (!email.trim().includes("@")) return "Please enter a valid email address.";
    if (phone.trim().length < 8) return "Please enter a valid phone number.";
    if (password.length < 8) return "Password must be at least 8 characters.";
    if (password !== confirmPassword) return "Passwords do not match.";
    if (displayName.trim().length < 2) return "Display name must be at least 2 characters.";
    if (bio.trim().length < 10) return "Bio must be at least 10 characters.";
    return null;
  };

  const validateStep2 = () => {
    const validPlatforms = platforms.filter(
      (p) => p.handle.trim() && Number(p.followers) >= 0 && p.followers !== ""
    );
    if (validPlatforms.length === 0) {
      return "Add at least one social platform with a handle and follower count.";
    }
    const niches = nichesInput
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (niches.length === 0) return "Add at least one niche (e.g., fashion, food).";
    if (promotionModes.length === 0) return "Select at least one promotion mode.";
    return null;
  };

  const validateStep3 = () => {
    if (!city.trim()) return "Primary city is required.";
    if (!stateName.trim()) return "State is required.";
    const hasContact = [
      whatsappNumber,
      phoneNumber,
      businessEmail,
      instagramDmUrl,
      managerContact,
    ].some((v) => v.trim().length > 0);
    if (!hasContact) {
      return "Add at least one direct reachout channel (WhatsApp, Call, Email, IG DM, or Manager).";
    }
    return null;
  };

  const handleNext = () => {
    setErrorMsg("");
    const err = step === 1 ? validateStep1() : validateStep2();
    if (err) {
      setErrorMsg(err);
      return;
    }
    setStep((s) => Math.min(3, s + 1));
  };

  const buildPayload = () => {
    const niches = nichesInput
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const serviceableCities = serviceableInput
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const cleanPlatforms = platforms
      .filter((p) => p.handle.trim())
      .map((p) => ({
        name: p.name,
        handle: p.handle.trim(),
        followers: Math.max(0, Number(p.followers || 0)),
        ...(p.profileUrl.trim() ? { profileUrl: p.profileUrl.trim() } : {}),
      }));

    return {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      password,
      profile: {
        displayName: displayName.trim(),
        bio: bio.trim(),
        niches,
        platforms: cleanPlatforms,
        location: {
          city: city.trim().toLowerCase(),
          state: stateName.trim().toLowerCase(),
          serviceableCities,
        },
        promotionModes,
        chatSettings: { mode: chatMode },
        contact: {
          whatsappNumber: whatsappNumber.trim() || null,
          phoneNumber: phoneNumber.trim() || null,
          businessEmail: businessEmail.trim() || null,
          instagramDmUrl: instagramDmUrl.trim() || null,
          managerContact: managerContact.trim() || null,
        },
      },
    };
  };

  const handlePayAndActivate = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    const err = validateStep3();
    if (err) {
      setErrorMsg(err);
      return;
    }

    setPaying(true);
    try {
      const orderData = await paymentService.initiateInfluencerPayment(
        buildPayload()
      );

      // Handle dev/mock auto-complete if backend ever returns tokens directly
      if (orderData?.accessToken && orderData?.user) {
        setSession(orderData);
        toast.success("Creator profile activated!");
        navigate("/influencer/dashboard", { replace: true });
        return;
      }

      const sdkLoaded = await loadRazorpay();
      if (!sdkLoaded || !window.Razorpay) {
        throw new Error(
          "Could not load Razorpay Checkout. Please check your connection and try again."
        );
      }

      const razorpayOptions = {
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "InfluencerBridge",
        description: "Monthly ₹999 Verified Creator Listing (30 Days)",
        order_id: orderData.orderId,
        prefill: {
          name: name.trim(),
          email: email.trim(),
          contact: phone.trim(),
        },
        theme: { color: "#6366F1" },
        handler: async (response) => {
          try {
            const completeData =
              await paymentService.completeInfluencerRegistration({
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              });

            if (completeData?.accessToken && completeData?.user) {
              setSession(completeData);
              toast.success("Payment verified! Welcome to Creator Studio.");
              navigate("/influencer/dashboard", { replace: true });
            } else {
              setCompleted(true);
              toast.success("Creator profile activated!");
            }
          } catch (verifyErr) {
            setErrorMsg(
              getApiErrorMessage(
                verifyErr,
                "Payment verification failed. Contact support with your payment ID."
              )
            );
          } finally {
            setPaying(false);
          }
        },
        modal: {
          ondismiss: () => {
            setPaying(false);
            toast("Checkout closed — your details are still saved here.");
          },
        },
      };

      const rzp = new window.Razorpay(razorpayOptions);
      rzp.on("payment.failed", (resp) => {
        setPaying(false);
        setErrorMsg(
          resp?.error?.description ||
            "Payment failed. Please retry — your form inputs are preserved."
        );
      });
      rzp.open();
    } catch (initErr) {
      setPaying(false);
      setErrorMsg(
        getApiErrorMessage(
          initErr,
          "Could not start ₹999 Razorpay checkout. Please check your details or try again."
        )
      );
    }
  };

  if (completed) {
    return (
      <div className="space-y-5 rounded-2xl border border-border bg-card p-8 text-center shadow-2xl shadow-black/20">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
        <h1 className="font-heading text-2xl font-bold text-foreground">
          You&apos;re live on InfluencerBridge!
        </h1>
        <p className="text-sm text-muted-foreground">
          Your ₹999 creator listing payment is verified and your profile is active.
        </p>
        <Link
          to="/login"
          className={buttonVariants({ variant: "primary", size: "lg" })}
        >
          Sign In to Creator Studio
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-white/10 dark:bg-[#111524] dark:shadow-2xl dark:shadow-black/40">
      <div className="space-y-2 text-center">
        <div>
          <Link
            to="/join"
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Change plan</span>
          </Link>
        </div>
        <div>
          <Badge variant="success">₹999 / month Verified Listing</Badge>
        </div>
        <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
          Join as a Verified Creator
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          30-day verified listing pass with 0% commission on brand deals.
          Profiles auto-pause if not renewed.
        </p>
        <p className="text-xs text-slate-400">
          <span className="text-red-500">*</span> Required fields
        </p>
      </div>

      {step === 1 && (
        <div className="space-y-3">
          <GoogleAuthButton
            role="influencer"
            onSuccess={(u) => {
              toast.success("Signed in with Google!");
              navigate(getHomePathForUser(u), { replace: true });
            }}
            onNeedsVerification={(res) => {
              toast.success("Click the verification link sent to your email.");
              navigate(
                `/verify-email-sent?email=${encodeURIComponent(
                  res?.user?.email || email.trim()
                )}`,
                { replace: true }
              );
            }}
          />
          <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-slate-400">
            <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
            <span>or continue with</span>
            <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
          </div>
        </div>
      )}

      {/* Progress Stepper */}
      <div className="grid grid-cols-3 gap-2">
        {STEPS.map((s) => {
          const isActive = step === s.num;
          const isDone = step > s.num;
          return (
            <div
              key={s.num}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-3 py-2 text-xs transition-colors",
                isActive
                  ? "border-primary bg-primary/10 text-foreground"
                  : isDone
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500 dark:text-emerald-400"
                  : "border-border bg-inset text-muted-foreground"
              )}
            >
              <span
                className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                  isActive
                    ? "bg-primary text-white"
                    : isDone
                    ? "bg-emerald-500 text-white"
                    : "bg-card border border-border"
                )}
              >
                {isDone ? <Check className="h-3 w-3" /> : s.num}
              </span>
              <span className="truncate font-medium">{s.title}</span>
            </div>
          );
        })}
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handlePayAndActivate}>
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="inf-name" className="text-xs font-medium">
                    Full Name
                    <RequiredStar />
                  </Label>
                  <Input
                    id="inf-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Riya Desai"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="inf-display" className="text-xs font-medium">
                    Creator Display Name
                    <RequiredStar />
                  </Label>
                  <Input
                    id="inf-display"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g., Riya Style Studio"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="inf-email" className="text-xs font-medium">
                    Account Email
                    <RequiredStar />
                  </Label>
                  <Input
                    id="inf-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="riya@example.com"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="inf-phone" className="text-xs font-medium">
                    Phone Number
                    <RequiredStar />
                  </Label>
                  <PhoneInput
                    id="inf-phone"
                    value={phone}
                    onChange={setPhone}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="inf-pw" className="text-xs font-medium">
                    Password (min 8 chars)
                    <RequiredStar />
                  </Label>
                  <div className="relative">
                    <Input
                      id="inf-pw"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="inf-cpw" className="text-xs font-medium">
                    Confirm Password
                    <RequiredStar />
                  </Label>
                  <Input
                    id="inf-cpw"
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="inf-bio" className="text-xs font-medium">
                  Creator Bio (min 10 chars)
                  <RequiredStar />
                </Label>
                <Textarea
                  id="inf-bio"
                  rows={3}
                  maxLength={1000}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Describe your content style, audience, and the types of brands/local stores you promote..."
                  required
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <Link
                  to="/login"
                  className="text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Already registered? Sign In
                </Link>
                <Button type="button" variant="primary" onClick={handleNext}>
                  Next: Social &amp; Niches
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.18 }}
              className="space-y-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">
                    Social Platforms (Handle &amp; Followers)
                    <RequiredStar />
                  </Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={addPlatform}
                  >
                    <Plus className="h-3 w-3" />
                    Add Platform
                  </Button>
                </div>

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
                        placeholder="@handle"
                        value={plat.handle}
                        onChange={(e) =>
                          updatePlatform(idx, "handle", e.target.value)
                        }
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        type="number"
                        min={0}
                        placeholder="Followers"
                        value={plat.followers}
                        onChange={(e) =>
                          updatePlatform(idx, "followers", e.target.value)
                        }
                        className="h-9 text-xs tabular-nums"
                      />
                    </div>
                    <div className="flex gap-1.5 sm:col-span-4">
                      <Input
                        placeholder="https://... (optional)"
                        value={plat.profileUrl}
                        onChange={(e) =>
                          updatePlatform(idx, "profileUrl", e.target.value)
                        }
                        className="h-9 flex-1 text-xs"
                      />
                      {platforms.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => removePlatform(idx)}
                          aria-label="Remove platform"
                          className="text-destructive hover:bg-destructive/15"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="inf-niches" className="text-xs font-medium">
                  Category / Niches (comma-separated)
                  <RequiredStar />
                </Label>
                <Input
                  id="inf-niches"
                  value={nichesInput}
                  onChange={(e) => setNichesInput(e.target.value)}
                  placeholder="fashion, jewelry, bridal"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-xs font-medium">
                    Promotion Modes
                    <RequiredStar />
                  </Label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { value: "PHYSICAL_VISIT", label: "Physical Visit" },
                      { value: "ONLINE", label: "Online" },
                    ].map((m) => {
                      const active = promotionModes.includes(m.value);
                      return (
                        <button
                          key={m.value}
                          type="button"
                          onClick={() => togglePromotionMode(m.value)}
                          className={cn(
                            "rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors",
                            active
                              ? "border-primary bg-primary/15 text-primary dark:text-indigo-300"
                              : "border-border bg-inset text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-medium">Chat Unlock Policy</Label>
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

              <div className="flex items-center justify-between pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(1)}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <Button type="button" variant="primary" onClick={handleNext}>
                  Next: Location & Checkout
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step-3"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.18 }}
              className="space-y-5"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="inf-city" className="text-xs font-medium">
                    Primary City
                    <RequiredStar />
                  </Label>
                  <Input
                    id="inf-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g., Surat"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="inf-state" className="text-xs font-medium">
                    State
                    <RequiredStar />
                  </Label>
                  <Input
                    id="inf-state"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="e.g., Gujarat"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="inf-serviceable" className="text-xs font-medium">
                  Serviceable Cities (optional, comma-separated)
                </Label>
                <Input
                  id="inf-serviceable"
                  value={serviceableInput}
                  onChange={(e) => setServiceableInput(e.target.value)}
                  placeholder="surat, navsari, vapi"
                />
              </div>

              <div className="space-y-3 rounded-xl border border-border bg-inset p-4">
                <div className="space-y-0.5">
                  <h3 className="text-xs font-semibold text-foreground">
                    Direct Reachout Channels (Add at least 1)
                    <RequiredStar />
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Only channels you add appear on your profile.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="inf-wa" className="text-[11px] text-muted-foreground">
                      WhatsApp number
                    </Label>
                    <PhoneInput
                      id="inf-wa"
                      value={whatsappNumber}
                      onChange={setWhatsappNumber}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="inf-call" className="text-[11px] text-muted-foreground">
                      Direct call number
                    </Label>
                    <PhoneInput
                      id="inf-call"
                      value={phoneNumber}
                      onChange={setPhoneNumber}
                    />
                  </div>
                  <Input
                    type="email"
                    placeholder="Business email"
                    value={businessEmail}
                    onChange={(e) => setBusinessEmail(e.target.value)}
                  />
                  <Input
                    placeholder="Instagram DM URL"
                    value={instagramDmUrl}
                    onChange={(e) => setInstagramDmUrl(e.target.value)}
                  />
                  <Input
                    placeholder="Manager contact (optional)"
                    value={managerContact}
                    onChange={(e) => setManagerContact(e.target.value)}
                    className="sm:col-span-2"
                  />
                </div>
              </div>

              {/* Order Summary */}
              <div className="space-y-2 rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-foreground">
                    Monthly Verified Creator Listing (30 Days)
                  </span>
                  <span className="font-heading text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    ₹999 / mo
                  </span>
                </div>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
                  Secured by Razorpay. Profile activates immediately after verified payment.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(2)}
                  disabled={paying}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={paying}
                >
                  {paying ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    "Pay ₹999 & Activate Profile"
                  )}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </form>
    </div>
  );
}
