import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import toast from "react-hot-toast";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { authService } from "@/services/auth.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import PhoneInput from "@/components/common/PhoneInput";
import AuthModeToggle from "@/components/auth/AuthModeToggle";
import InfluencerRegisterPage from "@/pages/influencer/InfluencerRegisterPage";
import { FadeUp } from "@/components/common/MotionPrimitives";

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
  const [searchParams] = useSearchParams();

  const rawRole = String(searchParams.get("role") || "").toLowerCase();
  const isBusinessRole = rawRole === "business" || rawRole === "user";
  const isInfluencerRole = rawRole === "influencer";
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

  if (!isBusinessRole && !isInfluencerRole) {
    return <Navigate to="/join" replace state={location.state} />;
  }

  if (isInfluencerRole) {
    return <InfluencerRegisterPage />;
  }

  return (
    <FadeUp>
      <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8 dark:border-white/10 dark:bg-[#111524] dark:shadow-2xl dark:shadow-black/40">
        {step === "done" ? (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-heading text-2xl font-bold text-slate-900 dark:text-white">
                You&apos;re all set!
              </h1>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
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
            <AuthModeToggle
              active="register"
              registerTo="/join"
              linkState={location.state}
            />

            <div className="space-y-2 text-center">
              <div>
                <Link
                  to="/join"
                  state={location.state}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Change plan</span>
                </Link>
              </div>
              <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {step === "otp" ? "Verify your email" : "Create your free account"}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {step === "otp"
                  ? `Enter the 6-digit code sent to ${email}`
                  : "User / Business account — free forever with zero platform fees."}
              </p>
            </div>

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
                    className="h-12 rounded-xl border-slate-200 bg-slate-50 text-center font-heading text-xl font-bold tracking-[0.3em] tabular-nums dark:border-white/10 dark:bg-[#1D2437] dark:text-white"
                    autoFocus
                    required
                  />

                  <button
                    type="submit"
                    disabled={submitting || otp.length !== 6}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition-[transform,filter] duration-150 hover:-translate-y-0.5 hover:from-indigo-400 hover:to-violet-400 disabled:pointer-events-none disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <span>Verify &amp; Create Account</span>
                    )}
                  </button>

                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setStep("details");
                        setErrorMsg("");
                      }}
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Edit email
                    </button>

                    <button
                      type="button"
                      disabled={cooldown > 0 || submitting}
                      onClick={handleResendOtp}
                      className="font-medium text-indigo-600 hover:underline disabled:opacity-50 dark:text-indigo-400"
                    >
                      {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
                    </button>
                  </div>
                </motion.form>
              ) : (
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
                    <Label
                      htmlFor="reg-name"
                      className="text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Full Name
                    </Label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        id="reg-name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g., Aarav Jewels Surat"
                        className="h-11 rounded-xl border-slate-200 bg-slate-50 pl-10 text-slate-900 placeholder:text-slate-400 dark:border-white/10 dark:bg-[#1D2437] dark:text-white dark:placeholder:text-slate-400"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="reg-email"
                        className="text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Email
                      </Label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input
                          id="reg-email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@business.com"
                          className="h-11 rounded-xl border-slate-200 bg-slate-50 pl-10 text-slate-900 placeholder:text-slate-400 dark:border-white/10 dark:bg-[#1D2437] dark:text-white dark:placeholder:text-slate-400"
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="reg-phone"
                        className="text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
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
                    <Label
                      htmlFor="reg-password"
                      className="text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Password
                    </Label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        id="reg-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="h-11 rounded-xl border-slate-200 bg-slate-50 pl-10 pr-10 text-slate-900 placeholder:text-slate-400 dark:border-white/10 dark:bg-[#1D2437] dark:text-white dark:placeholder:text-slate-400"
                        minLength={8}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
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
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {strength.label}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="reg-confirm"
                      className="text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Confirm Password
                    </Label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <Input
                        id="reg-confirm"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="h-11 rounded-xl border-slate-200 bg-slate-50 pl-10 text-slate-900 placeholder:text-slate-400 dark:border-white/10 dark:bg-[#1D2437] dark:text-white dark:placeholder:text-slate-400"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition-[transform,filter] duration-150 hover:-translate-y-0.5 hover:from-indigo-400 hover:to-violet-400 disabled:pointer-events-none disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Sending OTP...</span>
                      </>
                    ) : (
                      <>
                        <span>Continue &amp; Verify Email</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </motion.form>
              )}
            </AnimatePresence>

            <p className="border-t border-slate-200 pt-4 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
              Already have an account?{" "}
              <Link
                to="/login"
                state={location.state}
                className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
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
