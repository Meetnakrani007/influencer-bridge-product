import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { getHomePathForUser, useAuth } from "@/context/AuthContext";
import { authService } from "@/services/auth.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import AuthModeToggle from "@/components/auth/AuthModeToggle";
import GoogleAuthButton from "@/components/auth/GoogleAuthButton";
import { FadeUp } from "@/components/common/MotionPrimitives";

export default function LoginPage() {
  const { login, setSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = location.state?.from?.pathname;

  // Step state: "credentials" | "2fa" | "recover"
  const [stage, setStage] = useState("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [twoFactorToken, setTwoFactorToken] = useState("");
  const [code, setCode] = useState("");
  const [useBackupCode, setUseBackupCode] = useState(false);

  const [recoveryOtp, setRecoveryOtp] = useState("");
  const [recoverySent, setRecoverySent] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const [errorMsg, setErrorMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const finishRedirect = (signedInUser, message = "Welcome back!") => {
    toast.success(message);
    const defaultPath = getHomePathForUser(signedInUser);
    const destination =
      signedInUser?.role === "INFLUENCER" &&
      defaultPath === "/subscription/activate"
        ? defaultPath
        : fromPath || defaultPath;
    navigate(destination, { replace: true });
  };

  const handleSubmitCredentials = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);
    try {
      const result = await login({ email: email.trim(), password });
      if (result?.requires2FA) {
        setTwoFactorToken(result.twoFactorToken);
        setCode("");
        setUseBackupCode(false);
        setStage("2fa");
        return;
      }
      finishRedirect(result?.user);
    } catch (err) {
      if (err?.response?.data?.code === "EMAIL_NOT_VERIFIED") {
        toast("Please verify your email address first.");
        navigate(
          `/verify-email-sent?email=${encodeURIComponent(email.trim())}`,
          { replace: true }
        );
        return;
      }
      setErrorMsg(getApiErrorMessage(err, "Invalid email or password"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify2FA = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);
    try {
      const data = await authService.verifyLogin2FA({
        twoFactorToken,
        code: code.trim(),
        isBackupCode: useBackupCode,
      });
      setSession(data);
      finishRedirect(data?.user);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Invalid verification code"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendRecoveryOtp = async () => {
    setErrorMsg("");
    setSubmitting(true);
    try {
      await authService.send2FARecoveryOtp(twoFactorToken);
      setRecoverySent(true);
      setCooldown(60);
      toast.success("Recovery code sent to your email!");
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Could not send recovery OTP"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyRecovery = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);
    try {
      const data = await authService.verify2FARecoveryOtp({
        twoFactorToken,
        otp: recoveryOtp.trim(),
      });
      setSession(data);
      finishRedirect(
        data?.user,
        "2FA disabled safely. You can set it up again in Profile Settings."
      );
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Invalid recovery code"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FadeUp>
      <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8 dark:border-white/10 dark:bg-[#111524] dark:shadow-2xl dark:shadow-black/40">
        {stage === "credentials" && (
          <>
            <AuthModeToggle
              active="login"
              registerTo="/join"
              linkState={location.state}
            />

            <div className="space-y-1.5 text-center">
              <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Sign in to your account
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Enter your email and password to continue.
              </p>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <GoogleAuthButton
              role="business"
              onSuccess={(u) => finishRedirect(u, "Signed in with Google!")}
              onNeedsVerification={(res) => {
                const targetEmail = res?.user?.email || email.trim();
                toast.success("Check your email to verify your account.");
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

            <form onSubmit={handleSubmitCredentials} className="space-y-4">
              <div className="space-y-1.5">
                <Label
                  htmlFor="login-email"
                  className="text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Email Address
                </Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-11 rounded-xl border-slate-200 bg-slate-50 pl-10 text-slate-900 placeholder:text-slate-400 dark:border-white/10 dark:bg-[#1D2437] dark:text-white dark:placeholder:text-slate-400"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="login-password"
                    className="text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Password
                  </Label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="h-11 rounded-xl border-slate-200 bg-slate-50 pl-10 pr-10 text-slate-900 placeholder:text-slate-400 dark:border-white/10 dark:bg-[#1D2437] dark:text-white dark:placeholder:text-slate-400"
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
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition-[transform,filter] duration-150 hover:-translate-y-0.5 hover:from-indigo-400 hover:to-violet-400 disabled:pointer-events-none disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <span>Sign In</span>
                )}
              </button>
            </form>

            <p className="border-t border-slate-200 pt-4 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
              Don&apos;t have an account?{" "}
              <Link
                to="/join"
                state={location.state}
                className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Create Account
              </Link>
            </p>
          </>
        )}

        {stage === "2fa" && (
          <div className="space-y-5">
            <div className="space-y-2 text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h1 className="font-heading text-xl font-bold text-foreground">
                Two-Factor Verification
              </h1>
              <p className="text-xs text-muted-foreground">
                {useBackupCode
                  ? "Enter one of your single-use backup codes (XXXX-XXXX)."
                  : "Enter the 6-digit code from Google Authenticator."}
              </p>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleVerify2FA} className="space-y-4">
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={useBackupCode ? "ABCD-EFGH" : "123456"}
                inputMode={useBackupCode ? "text" : "numeric"}
                maxLength={useBackupCode ? 12 : 6}
                className="h-12 rounded-xl text-center font-heading text-lg font-bold tracking-[0.25em] tabular-nums"
                autoFocus
                required
              />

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
                    Verifying...
                  </>
                ) : (
                  "Verify & Sign In"
                )}
              </Button>
            </form>

            <div className="flex flex-col items-center gap-2 border-t border-border pt-4 text-xs">
              <button
                type="button"
                onClick={() => {
                  setUseBackupCode((prev) => !prev);
                  setCode("");
                  setErrorMsg("");
                }}
                className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {useBackupCode
                  ? "Use 6-digit authenticator code instead"
                  : "Use a Backup Code"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStage("recover");
                  setErrorMsg("");
                  setRecoveryOtp("");
                  setRecoverySent(false);
                }}
                className="text-muted-foreground hover:text-foreground hover:underline"
              >
                Lost your phone? Recover via Email
              </button>

              <button
                type="button"
                onClick={() => {
                  setStage("credentials");
                  setErrorMsg("");
                }}
                className="mt-1 inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="h-3 w-3" />
                Back to Sign In
              </button>
            </div>
          </div>
        )}

        {stage === "recover" && (
          <div className="space-y-5">
            <div className="space-y-2 text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
                <Mail className="h-6 w-6" />
              </div>
              <h1 className="font-heading text-xl font-bold text-foreground">
                Recover Account via Email
              </h1>
              <p className="text-xs leading-relaxed text-muted-foreground">
                We&apos;ll send a 6-digit recovery OTP to your registered email.
                Verifying it will safely disable your lost authenticator app and
                sign you in.
              </p>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {!recoverySent ? (
              <Button
                type="button"
                variant="primary"
                size="lg"
                className="w-full"
                disabled={submitting}
                onClick={handleSendRecoveryOtp}
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Send Recovery OTP to Email
              </Button>
            ) : (
              <form onSubmit={handleVerifyRecovery} className="space-y-4">
                <Input
                  value={recoveryOtp}
                  onChange={(e) =>
                    setRecoveryOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="6-digit OTP"
                  inputMode="numeric"
                  maxLength={6}
                  className="h-12 rounded-xl text-center font-heading text-lg font-bold tracking-[0.25em] tabular-nums"
                  required
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  disabled={submitting || recoveryOtp.length !== 6}
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Verify &amp; Disable Lost 2FA
                </Button>
                <div className="text-center">
                  <button
                    type="button"
                    disabled={cooldown > 0 || submitting}
                    onClick={handleSendRecoveryOtp}
                    className="text-xs font-medium text-primary hover:underline disabled:opacity-50"
                  >
                    {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
                  </button>
                </div>
              </form>
            )}

            <button
              type="button"
              onClick={() => {
                setStage("2fa");
                setErrorMsg("");
              }}
              className="mx-auto flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3 w-3" />
              Back to Authenticator Code
            </button>
          </div>
        )}
      </div>
    </FadeUp>
  );
}
