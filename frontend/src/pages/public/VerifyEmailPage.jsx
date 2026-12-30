import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { AlertCircle, CheckCircle2, Loader2, Mail } from "lucide-react";
import { getHomePathForUser, useAuth } from "@/context/AuthContext";
import { authService } from "@/services/auth.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FadeUp } from "@/components/common/MotionPrimitives";

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const { setSession } = useAuth();
  const navigate = useNavigate();

  const [state, setState] = useState("verifying"); // verifying | success | error
  const [errorMsg, setErrorMsg] = useState("");
  const [verifiedUser, setVerifiedUser] = useState(null);
  const [resendEmail, setResendEmail] = useState("");
  const [resending, setResending] = useState(false);
  const [resentMsg, setResentMsg] = useState("");
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    if (!token) {
      setState("error");
      setErrorMsg("Verification token is missing from this link.");
      return;
    }

    authService
      .verifyEmailGet(token)
      .then((data) => {
        setSession(data);
        setVerifiedUser(data?.user || null);
        setState("success");
        toast.success("Email verified! Welcome to InfluencerBridge.");

        const payload = {
          type: "EMAIL_VERIFIED",
          email: String(data?.user?.email || "").toLowerCase(),
          user: data?.user || null,
          at: Date.now(),
        };
        try {
          if (typeof BroadcastChannel !== "undefined") {
            const ch = new BroadcastChannel("ib_auth_channel");
            ch.postMessage(payload);
            ch.close();
          }
        } catch {
          // Ignore BroadcastChannel errors
        }
        try {
          localStorage.setItem("ib_email_verified_event", JSON.stringify(payload));
        } catch {
          // Ignore storage errors
        }
      })
      .catch((err) => {
        setState("error");
        setErrorMsg(
          getApiErrorMessage(
            err,
            "This verification link is invalid or has expired."
          )
        );
      });
  }, [token, setSession]);

  useEffect(() => {
    if (state !== "success" || !verifiedUser) return;
    const t = setTimeout(() => {
      navigate(getHomePathForUser(verifiedUser), { replace: true });
    }, 2000);
    return () => clearTimeout(t);
  }, [state, verifiedUser, navigate]);

  const handleResend = async (e) => {
    e.preventDefault();
    setResentMsg("");
    setErrorMsg("");
    setResending(true);
    try {
      const res = await authService.resendVerification(
        resendEmail.trim().toLowerCase()
      );
      setResentMsg(res?.message || "Fresh verification link sent!");
      toast.success("Verification link sent!");
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, "Could not send a new link."));
    } finally {
      setResending(false);
    }
  };

  return (
    <FadeUp>
      <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm sm:p-8 dark:border-white/10 dark:bg-[#111524] dark:shadow-2xl dark:shadow-black/40">
        {state === "verifying" && (
          <div className="space-y-4 py-6">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-indigo-500/25 bg-indigo-500/15 text-indigo-400">
              <Loader2 className="h-7 w-7 animate-spin" />
            </div>
            <h1 className="font-heading text-xl font-bold text-foreground">
              Verifying your email...
            </h1>
            <p className="text-xs text-muted-foreground">
              Please hold on while we activate your account.
            </p>
          </div>
        )}

        {state === "success" && (
          <div className="space-y-5 py-4">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-500">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-heading text-2xl font-bold text-foreground">
                Email Verified!
              </h1>
              <p className="text-xs text-muted-foreground">
                Your account is now active. Redirecting you to your workspace...
              </p>
            </div>
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              onClick={() =>
                navigate(getHomePathForUser(verifiedUser), { replace: true })
              }
            >
              Continue Now
            </Button>
          </div>
        )}

        {state === "error" && (
          <div className="space-y-5 text-left">
            <div className="space-y-2 text-center">
              <div className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-destructive/30 bg-destructive/10 text-destructive">
                <AlertCircle className="h-7 w-7" />
              </div>
              <h1 className="font-heading text-xl font-bold text-foreground">
                Verification Link Invalid or Expired
              </h1>
              <p className="text-xs text-muted-foreground">{errorMsg}</p>
            </div>

            {resentMsg && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-600 dark:text-emerald-300">
                {resentMsg}
              </div>
            )}

            <form onSubmit={handleResend} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="retry-email" className="text-xs font-medium">
                  Enter your email to get a new link{" "}
                  <span className="text-red-500">*</span>
                </Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    id="retry-email"
                    type="email"
                    value={resendEmail}
                    onChange={(e) => setResendEmail(e.target.value)}
                    placeholder="you@example.com"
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
                disabled={resending}
              >
                {resending && <Loader2 className="h-4 w-4 animate-spin" />}
                Resend Fresh Verification Link
              </Button>
            </form>

            <p className="text-center text-xs text-muted-foreground">
              <Link to="/login" className="font-semibold text-primary hover:underline">
                Return to Sign In
              </Link>
            </p>
          </div>
        )}
      </div>
    </FadeUp>
  );
}
