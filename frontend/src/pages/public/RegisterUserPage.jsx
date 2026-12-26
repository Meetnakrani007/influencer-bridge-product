import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import toast from "react-hot-toast";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { authService } from "@/services/auth.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import PhoneInput from "@/components/common/PhoneInput";
import { FadeUp } from "@/components/common/MotionPrimitives";

const ROLE_CARDS = [
  {
    key: "user",
    title: "User / Business",
    subtitle: "Hire creators & send briefs (Free)",
    icon: Briefcase,
  },
  {
    key: "influencer",
    title: "Influencer / Creator",
    subtitle: "List profile & receive deals (₹999)",
    icon: Sparkles,
  },
];

const CREATOR_PERKS = [
  { icon: BadgeCheck, text: "Verified profile discovered across India" },
  { icon: MessageSquare, text: "Choose Instant Chat or Accept-gated chat" },
  { icon: ShieldCheck, text: "Moderated inbox with 24-hr anti-spam rules" },
];

function getPasswordStrength(pw) {
  if (!pw) return { score: 0, label: "", color: "bg-border" };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) || /[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) score += 1;
  if (score === 1) return { score: 1, label: "Fair", color: "bg-amber-500" };
  if (score === 2) return { score: 2, label: "Good", color: "bg-indigo-500" };
  return { score: 3, label: "Strong", color: "bg-emerald-500" };
}

export default function RegisterUserPage() {
  const { registerUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const roleParam = searchParams.get("role") === "influencer" ? "influencer" : "user";
  const from = location.state?.from?.pathname || "/";

  // Business signup sub-step: "details" | "otp" | "done"
  const [step, setStep] = useState("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const strength = getPasswordStrength(password);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const selectRole = (nextRole) => {
    const next = new URLSearchParams(searchParams);
    next.set("role", nextRole);
    setSearchParams(next, { replace: true });
    setErrorMsg("");
  };

  const handleSendOtpStep = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (name.trim().length < 2) {
      setErrorMsg("Please enter your full name (at least 2 characters).");
      return;
    }
    if (!email.trim().includes("@")) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }
    if (phone.trim().length < 8) {
      setErrorMsg("Please enter a valid phone number.");
      return;
    }
    if (password.length < 8) {
      setErrorMsg("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await authService.sendRegisterOtp(email.trim().toLowerCase());
      setOtp("");
      setCooldown(60);
      setStep("otp");
      toast.success("6-digit verification code sent to your email!");
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Could not send verification OTP."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    setErrorMsg("");
    setSubmitting(true);
    try {
      await authService.sendRegisterOtp(email.trim().toLowerCase());
      setCooldown(60);
      toast.success("Verification code resent!");
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Could not resend OTP."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyAndCreate = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    if (otp.length !== 6) {
      setErrorMsg("Enter the 6-digit code sent to your email.");
      return;
    }

    setSubmitting(true);
    try {
      const verifyData = await authService.verifyRegisterOtp({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      });

      await registerUser({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        password,
        emailVerificationToken: verifyData.emailVerificationToken,
      });

      toast.success("Email verified! Account created.");
      setStep("done");
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Verification failed. Please retry."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FadeUp>
      <div className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-2xl shadow-black/20 sm:p-8">
        {step === "done" ? (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-heading text-2xl font-bold text-foreground">
                You&apos;re all set!
              </h1>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Would you like to add an extra layer of protection with Google
                Authenticator (2FA)? You can also enable it anytime later in Profile
                Settings.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Button
                variant="outline"
                size="lg"
                onClick={() => navigate(from, { replace: true })}
              >
                Skip for now
              </Button>
              <Button
                variant="primary"
                size="lg"
                onClick={() => navigate("/profile", { replace: true })}
              >
                <ShieldCheck className="h-4 w-4" />
                Set up 2FA now
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 rounded-xl border border-border bg-inset p-1">
              <Link
                to="/login"
                state={location.state}
                className="rounded-lg py-2 text-center text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                Sign In
              </Link>
              <span className="rounded-lg bg-card py-2 text-center text-xs font-semibold text-foreground shadow-sm">
                Create Account
              </span>
            </div>

            <div className="space-y-1 text-center">
              <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
                {step === "otp" ? "Verify your email" : "Create your account"}
              </h1>
              <p className="text-xs text-muted-foreground">
                {step === "otp"
                  ? `Enter the 6-digit code sent to ${email}`
                  : "Select how you plan to use InfluencerBridge"}
              </p>
            </div>

            {step === "details" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {ROLE_CARDS.map((card) => {
                  const Icon = card.icon;
                  const active = roleParam === card.key;
                  return (
                    <button
                      key={card.key}
                      type="button"
                      onClick={() => selectRole(card.key)}
                      className={cn(
                        "flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all",
                        active
                          ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                          : "border-border bg-inset hover:border-foreground/20 hover:bg-muted/60"
                      )}
                    >
                      <div
                        className={cn(
                          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
                          active
                            ? "bg-primary text-white"
                            : "bg-card text-muted-foreground border border-border"
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="truncate text-xs font-semibold text-foreground">
                            {card.title}
                          </p>
                          <span
                            className={cn(
                              "flex size-4 shrink-0 items-center justify-center rounded-full border",
                              active ? "border-primary" : "border-muted-foreground/40"
                            )}
                          >
                            {active && <span className="size-2 rounded-full bg-primary" />}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                          {card.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <AnimatePresence mode="wait">
              {step === "otp" ? (
                <motion.form
                  key="otp-form"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  onSubmit={handleVerifyAndCreate}
                  className="space-y-4"
                >
                  {errorMsg && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <Input
                    value={otp}
                    onChange={(e) =>
                      setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="123456"
                    inputMode="numeric"
                    maxLength={6}
                    className="h-12 rounded-xl text-center font-heading text-xl font-bold tracking-[0.3em] tabular-nums"
                    autoFocus
                    required
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="w-full"
                    disabled={submitting || otp.length !== 6}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Verifying...
                      </>
                    ) : (
                      "Verify & Create Account"
                    )}
                  </Button>

                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setStep("details");
                        setErrorMsg("");
                      }}
                      className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Edit email
                    </button>

                    <button
                      type="button"
                      disabled={cooldown > 0 || submitting}
                      onClick={handleResendOtp}
                      className="font-medium text-primary hover:underline disabled:opacity-50"
                    >
                      {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
                    </button>
                  </div>
                </motion.form>
              ) : roleParam === "user" ? (
                <motion.form
                  key="user-form"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  onSubmit={handleSendOtpStep}
                  className="space-y-4"
                >
                  {errorMsg && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="reg-name" className="text-xs font-medium text-text-secondary">
                      Full Name
                    </Label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="reg-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g., Aarav Jewels Surat"
                        className="h-11 rounded-xl pl-10"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-email" className="text-xs font-medium text-text-secondary">
                        Email
                      </Label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id="reg-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@business.com"
                          className="h-11 rounded-xl pl-10"
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="reg-phone" className="text-xs font-medium text-text-secondary">
                        Phone
                      </Label>
                      <PhoneInput
                        id="reg-phone"
                        value={phone}
                        onChange={setPhone}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="reg-password" className="text-xs font-medium text-text-secondary">
                      Password
                    </Label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="reg-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="h-11 rounded-xl pl-10 pr-10"
                        minLength={8}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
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
                    {password && (
                      <div className="flex items-center gap-2 pt-1">
                        <div className="flex flex-1 gap-1">
                          {[1, 2, 3].map((stepIdx) => (
                            <span
                              key={stepIdx}
                              className={`h-1 flex-1 rounded-full transition-colors ${
                                strength.score >= stepIdx ? strength.color : "bg-border"
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          {strength.label}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="reg-confirm" className="text-xs font-medium text-text-secondary">
                      Confirm Password
                    </Label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="reg-confirm"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="h-11 rounded-xl pl-10"
                        required
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="w-full"
                    disabled={submitting}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Sending OTP...
                      </>
                    ) : (
                      <>
                        Continue &amp; Verify Email
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </Button>
                </motion.form>
              ) : (
                <motion.div
                  key="influencer-onboarding"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-4 rounded-xl border border-primary/25 bg-inset p-5"
                >
                  <div className="space-y-1">
                    <h2 className="font-heading text-base font-semibold text-foreground">
                      One-time ₹999 Creator Listing
                    </h2>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Get discovered by local businesses &amp; brands directly with zero
                      commissions on your deals.
                    </p>
                  </div>

                  <div className="space-y-2">
                    {CREATOR_PERKS.map((perk) => {
                      const Icon = perk.icon;
                      return (
                        <div
                          key={perk.text}
                          className="flex items-center gap-2.5 text-xs text-text-secondary"
                        >
                          <Icon className="h-4 w-4 shrink-0 text-emerald-500" />
                          <span>{perk.text}</span>
                        </div>
                      );
                    })}
                  </div>

                  <Link
                    to="/influencer/register"
                    className={buttonVariants({
                      variant: "primary",
                      size: "lg",
                      className: "w-full",
                    })}
                  >
                    Continue to Creator Registration (₹999)
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </motion.div>
              )}
            </AnimatePresence>

            <p className="border-t border-border pt-4 text-center text-xs text-muted-foreground">
              Already have an account?{" "}
              <Link
                to="/login"
                state={location.state}
                className="font-semibold text-primary hover:underline"
              >
                Sign in
              </Link>
            </p>
          </>
        )}
      </div>
    </FadeUp>
  );
}
