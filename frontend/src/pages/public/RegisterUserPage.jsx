import { useState } from "react";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import toast from "react-hot-toast";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { getHomePathForUser, useAuth } from "@/context/AuthContext";
import { getApiErrorMessage } from "@/utils/formatters";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import PhoneInput from "@/components/common/PhoneInput";
import AuthModeToggle from "@/components/auth/AuthModeToggle";
import GoogleAuthButton from "@/components/auth/GoogleAuthButton";
import InfluencerRegisterPage from "@/pages/influencer/InfluencerRegisterPage";
import { FadeUp } from "@/components/common/MotionPrimitives";

function RequiredStar() {
  return (
    <span className="ml-1 text-red-500" aria-hidden="true">
      *
    </span>
  );
}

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

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const strength = getPasswordStrength(password);

  if (!isBusinessRole && !isInfluencerRole) {
    return <Navigate to="/join" replace state={location.state} />;
  }

  if (isInfluencerRole) {
    return <InfluencerRegisterPage />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    const errs = {};

    if (name.trim().length < 2) {
      errs.name = "Full / business name must be at least 2 characters.";
    }
    if (!email.trim().includes("@")) {
      errs.email = "Enter a valid email address.";
    }
    if (phone.trim().length < 8) {
      errs.phone = "Enter a valid phone number.";
    }
    if (password.length < 8) {
      errs.password = "Password must be at least 8 characters.";
    }
    if (confirmPassword !== password) {
      errs.confirmPassword = "Passwords do not match.";
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setErrorMsg("Please fill in all required fields marked with *.");
      return;
    }

    setSubmitting(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      await registerUser({
        name: name.trim(),
        email: cleanEmail,
        phone: phone.trim(),
        password,
        role: "business",
      });

      toast.success("Verification link sent! Check your inbox.");
      navigate(`/verify-email-sent?email=${encodeURIComponent(cleanEmail)}`, {
        replace: true,
      });
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Could not create account."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FadeUp>
      <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8 dark:border-white/10 dark:bg-[#111524] dark:shadow-2xl dark:shadow-black/40">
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
            Create your free account
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            User / Business account — free forever with zero platform fees.
          </p>
          <p className="text-xs text-slate-400">
            <span className="text-red-500">*</span> Required fields
          </p>
        </div>

        <GoogleAuthButton
          role="business"
          onSuccess={(u) => {
            toast.success("Welcome to InfluencerBridge!");
            navigate(getHomePathForUser(u), { replace: true });
          }}
          onNeedsVerification={(res) => {
            const targetEmail = res?.user?.email || email.trim();
            toast.success("Check your email to click your verification link.");
            navigate(
              `/verify-email-sent?email=${encodeURIComponent(targetEmail)}`,
              { replace: true }
            );
          }}
        />

        <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-slate-400">
          <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
          <span>or continue with</span>
          <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label
              htmlFor="reg-name"
              className="text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Company / Full Name
              <RequiredStar />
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
            {fieldErrors.name && (
              <p className="text-[11px] text-red-400">{fieldErrors.name}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="reg-email"
              className="text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Email Address
              <RequiredStar />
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
            {fieldErrors.email && (
              <p className="text-[11px] text-red-400">{fieldErrors.email}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="reg-phone"
              className="text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Phone Number
              <RequiredStar />
            </Label>
            <PhoneInput
              id="reg-phone"
              value={phone}
              onChange={setPhone}
              required
            />
            {fieldErrors.phone && (
              <p className="text-[11px] text-red-400">{fieldErrors.phone}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="reg-password"
              className="text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Password
              <RequiredStar />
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
            {fieldErrors.password && (
              <p className="text-[11px] text-red-400">{fieldErrors.password}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="reg-confirm"
              className="text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Confirm Password
              <RequiredStar />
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
            {fieldErrors.confirmPassword && (
              <p className="text-[11px] text-red-400">
                {fieldErrors.confirmPassword}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition-[transform,filter] duration-150 hover:-translate-y-0.5 hover:from-indigo-400 hover:to-violet-400 disabled:pointer-events-none disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Creating account...</span>
              </>
            ) : (
              <>
                <span>Create Account &amp; Send Link</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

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
      </div>
    </FadeUp>
  );
}
