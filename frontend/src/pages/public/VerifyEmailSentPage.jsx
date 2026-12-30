import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Mail } from "lucide-react";
import { getHomePathForUser, useAuth } from "@/context/AuthContext";
import { authService } from "@/services/auth.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FadeUp } from "@/components/common/MotionPrimitives";

export default function VerifyEmailSentPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isAuthenticated, refreshUser } = useAuth();
  const [email, setEmail] = useState(searchParams.get("email") || "");
  const [cooldown, setCooldown] = useState(0);
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const handledVerifiedRef = useRef(false);

  const expectedEmail = (searchParams.get("email") || email || "")
    .trim()
    .toLowerCase();

  const completeAndRedirect = useCallback(
    async (verifiedUser) => {
      if (handledVerifiedRef.current) return;
      handledVerifiedRef.current = true;
      toast.success("Email verified! Redirecting...");
      try {
        await refreshUser();
      } catch {
        // Proceed with verified user payload if hydrate fails transiently
      }
      try {
        localStorage.removeItem("ib_email_verified_event");
      } catch {
        // Ignore storage errors
      }
      const target = getHomePathForUser(verifiedUser || user);
      navigate(target, { replace: true });
    },
    [refreshUser, navigate, user]
  );

  // If already signed in & email-verified on this tab, leave "Check Your Inbox" immediately
  useEffect(() => {
    if (isAuthenticated && user?.isEmailVerified) {
      completeAndRedirect(user);
    }
  }, [isAuthenticated, user, completeAndRedirect]);

  // Listen across tabs for email verification completion (BroadcastChannel + localStorage fallback)
  useEffect(() => {
    const matchesTarget = (eventPayload) => {
      if (!eventPayload || eventPayload.type !== "EMAIL_VERIFIED") return false;
      const evEmail = String(eventPayload.email || "").trim().toLowerCase();
      if (expectedEmail && evEmail && evEmail !== expectedEmail) return false;
      return true;
    };

    let channel = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel("ib_auth_channel");
        channel.onmessage = (event) => {
          if (matchesTarget(event?.data)) {
            completeAndRedirect(event.data.user);
          }
        };
      }
    } catch {
      // Ignore BroadcastChannel errors
    }

    const handleStorage = (e) => {
      if (e.key === "ib_email_verified_event" && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (matchesTarget(parsed)) {
            completeAndRedirect(parsed.user);
          }
        } catch {
          // Ignore malformed payload
        }
      }
    };

    // Also catch verification if it happened just before this effect attached
    try {
      const recentRaw = localStorage.getItem("ib_email_verified_event");
      if (recentRaw) {
        const recent = JSON.parse(recentRaw);
        if (
          matchesTarget(recent) &&
          Date.now() - Number(recent.at || 0) < 5 * 60 * 1000
        ) {
          completeAndRedirect(recent.user);
        }
      }
    } catch {
      // Ignore storage errors
    }

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
      if (channel) {
        channel.close();
      }
    };
  }, [expectedEmail, completeAndRedirect]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleResend = async (e) => {
    e?.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes("@")) {
      setErrorMsg("Enter a valid email address.");
      return;
    }

    setSending(true);
    try {
      const res = await authService.resendVerification(cleanEmail);
      setCooldown(60);
      setStatusMsg(res?.message || "A fresh verification link has been sent.");
      toast.success("Verification link sent!");
    } catch (err) {
      setErrorMsg(
        getApiErrorMessage(err, "Could not resend verification link.")
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <FadeUp>
      <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8 dark:border-white/10 dark:bg-[#111524] dark:shadow-2xl dark:shadow-black/40">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-400">
            <Mail className="h-7 w-7" />
          </div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Check Your Inbox
          </h1>
          <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            We sent a one-time clickable verification link{" "}
            {email ? (
              <>
                to <span className="font-semibold text-foreground">{email}</span>
              </>
            ) : (
              "to your email address"
            )}
            . Click the link to activate your account (expires in 30 minutes).
          </p>
        </div>

        {statusMsg && (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-600 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleResend} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="resend-email" className="text-xs font-medium">
              Email Address <span className="text-red-500 ml-1" aria-hidden="true">*</span>
            </Label>
            <Input
              id="resend-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-11 rounded-xl"
              required
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full"
            disabled={sending || cooldown > 0}
          >
            {sending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Sending link...
              </>
            ) : cooldown > 0 ? (
              `Resend Verification Link (${cooldown}s)`
            ) : (
              "Resend Verification Link"
            )}
          </Button>
        </form>

        <div className="border-t border-slate-200 pt-4 text-center dark:border-white/10">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </Link>
        </div>
      </div>
    </FadeUp>
  );
}
