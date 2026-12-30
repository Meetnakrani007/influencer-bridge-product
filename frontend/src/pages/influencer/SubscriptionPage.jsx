import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  AlertTriangle,
  BadgeCheck,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  Lock,
  Receipt,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { subscriptionService } from "@/services/subscription.service";
import { loadRazorpay } from "@/utils/loadRazorpay";
import { formatINR, getApiErrorMessage } from "@/utils/formatters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FadeUp } from "@/components/common/MotionPrimitives";

function truncateId(value) {
  const str = String(value || "").trim();
  if (!str) return "—";
  if (str.length <= 20) return str;
  return `${str.slice(0, 11)}…${str.slice(-6)}`;
}

function CopyableId({ value }) {
  const [copied, setCopied] = useState(false);
  if (!value) return <span className="text-slate-400">—</span>;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success("Copied payment ID");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={value}
      className="inline-flex items-center gap-1.5 rounded-md border border-transparent px-1.5 py-0.5 font-mono text-[11px] text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:border-white/15 dark:hover:bg-white/[0.06] dark:hover:text-white"
    >
      <span>{truncateId(value)}</span>
      {copied ? (
        <Check className="h-3 w-3 text-emerald-500" />
      ) : (
        <Copy className="h-3 w-3 opacity-60" />
      )}
    </button>
  );
}

function renderStatusPill(status) {
  const s = String(status || "").toLowerCase();
  if (s === "paid") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-emerald-700 capitalize dark:text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        paid
      </span>
    );
  }
  if (s === "failed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-rose-700 capitalize dark:text-rose-300">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-amber-700 capitalize dark:text-amber-300">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      {s === "created" ? "pending" : s || "pending"}
    </span>
  );
}

export default function SubscriptionPage() {
  const { user, setSession, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checkoutPhase, setCheckoutPhase] = useState(""); // "" | "opening" | "verifying"
  const [testOrder, setTestOrder] = useState(null);

  const isBusy = Boolean(checkoutPhase);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const data = await subscriptionService.getStatus();
      setStatusData(data);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load subscription status"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const completeVerification = async (
    { orderId, paymentId, signature = "" },
    wasLockedOut = false
  ) => {
    setCheckoutPhase("verifying");
    try {
      const result = await subscriptionService.verifyRenewalOrder({
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: signature,
      });

      setSession({
        user: result?.user || user,
        accessToken: result?.accessToken,
        refreshToken: result?.refreshToken,
        profile: result?.profile,
        subscriptionStatus: "active",
        isVerified: true,
        subscriptionExpiresAt: result?.profile?.subscriptionExpiresAt,
        nextPayableAmount: result?.subscription?.nextPayableAmount,
      });

      setTestOrder(null);
      await Promise.all([loadStatus(), refreshUser()]);

      toast.success(
        wasLockedOut
          ? "Payment verified! Your verified badge is now live."
          : "Payment verified! +30 days added to your subscription."
      );

      if (wasLockedOut) {
        navigate("/insights", { replace: true });
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Payment verification failed."));
    } finally {
      setCheckoutPhase("");
    }
  };

  const handlePayClick = async () => {
    const wasLockedOut =
      statusData?.subscriptionStatus !== "active" ||
      statusData?.isVerified === false;

    setCheckoutPhase("opening");
    try {
      const order = await subscriptionService.createRenewalOrder();

      // Explicit test-mode fallback ONLY when backend runs with SUBSCRIPTION_TEST_MODE=true
      if (order?.mode === "test" || order?.testMode === true) {
        setCheckoutPhase("");
        setTestOrder({ ...order, wasLockedOut });
        return;
      }

      if (order?.mode !== "razorpay" || !order?.keyId || !order?.orderId) {
        throw new Error("Invalid payment order response from server.");
      }

      const loaded = await loadRazorpay();
      if (!loaded || !window.Razorpay) {
        throw new Error(
          "Could not load Razorpay Checkout. Check your connection or ad blocker and try again."
        );
      }

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amount, // Paise returned by server
        currency: order.currency || "INR",
        order_id: order.orderId,
        name: "InfluencerBridge",
        description: "30-Day Verified Creator Subscription",
        image: `${window.location.origin}/logo.png`,
        prefill: {
          name: order.prefill?.name || user?.name || "",
          email: order.prefill?.email || user?.email || "",
          contact: order.prefill?.contact || user?.phone || "",
        },
        theme: { color: "#6366f1" },
        modal: {
          ondismiss: () => {
            setCheckoutPhase("");
            toast("Payment cancelled");
          },
        },
        handler: async (response) => {
          await completeVerification(
            {
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            },
            wasLockedOut
          );
        },
      });

      rzp.on("payment.failed", (resp) => {
        setCheckoutPhase("");
        toast.error(
          resp?.error?.description || "Payment failed. Please try again."
        );
      });

      rzp.open();
    } catch (err) {
      setCheckoutPhase("");
      toast.error(getApiErrorMessage(err, "Could not start Razorpay checkout."));
    }
  };

  if (loading && !statusData) {
    return (
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6">
        <Skeleton className="h-52 w-full rounded-3xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  const isExpiredOrPending =
    statusData?.subscriptionStatus !== "active" ||
    statusData?.isVerified === false;
  const amount = Number(statusData?.nextPayableAmount ?? 999);
  const daysRemaining = Math.max(0, Number(statusData?.daysRemaining ?? 0));
  const progressPct = Math.min(100, Math.round((daysRemaining / 30) * 100));
  const customReason = statusData?.customPriceReason || "";
  const transactions = statusData?.transactions || [];
  const expiresLabel = statusData?.subscriptionExpiresAt
    ? new Date(statusData.subscriptionExpiresAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Not active";

  const buttonLabel =
    checkoutPhase === "verifying"
      ? "Verifying payment..."
      : checkoutPhase === "opening"
      ? "Opening Razorpay Checkout..."
      : isExpiredOrPending
      ? `Activate Now — Pay ${formatINR(amount)}`
      : `Extend / Renew Early (+30 Days) — ${formatINR(amount)}`;

  return (
    <div className="relative min-h-full">
      {/* Subtle Ambient Glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 top-14 -z-10 h-80 ${
          isExpiredOrPending
            ? "bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(245,158,11,0.12),transparent_70%)]"
            : "bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(16,185,129,0.10),transparent_70%)]"
        }`}
      />

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <FadeUp className="space-y-1">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Creator Subscription
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage your 30-day verified creator listing pass and billing receipts.
          </p>
        </FadeUp>

        {/* Main Status Card */}
        <div
          className={
            isExpiredOrPending
              ? "space-y-6 rounded-3xl border border-amber-500/40 bg-gradient-to-br from-amber-500/[0.10] via-white to-rose-500/[0.08] p-6 shadow-sm sm:p-8 dark:from-amber-500/12 dark:via-[#0F1422] dark:to-rose-500/10 dark:shadow-xl"
              : "space-y-6 rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/[0.08] via-white to-indigo-500/[0.05] p-6 shadow-sm sm:p-8 dark:border-emerald-400/25 dark:from-emerald-500/[0.10] dark:via-[#0F1422] dark:to-[#0A0E18]"
          }
        >
          {isExpiredOrPending ? (
            <div className="flex items-start gap-3.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-amber-800 dark:text-amber-100">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-500 dark:text-amber-400" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Account Deactivated &amp; Unverified — Your profile is hidden
                  from brands until renewed.
                </p>
                <p className="text-xs leading-relaxed text-amber-800/80 dark:text-amber-100/80">
                  Activate your 30-day listing pass below to restore your verified
                  badge, public search visibility, Insights &amp; Notes, and inbox access.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Badge variant="success" className="px-3 py-1 text-xs">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Verified &amp; Active
                  </Badge>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Cycle #{statusData?.billingCycleNumber || 1}
                  </span>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                  <CalendarClock className="h-3.5 w-3.5" />
                  <span>{daysRemaining} days remaining</span>
                </div>
              </div>

              {/* Live 30-Day Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Current 30-day cycle progress</span>
                  <span className="font-medium text-emerald-600 tabular-nums dark:text-emerald-400">
                    {progressPct}% remaining
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.08]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* 3 Metric Boxes */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1 rounded-2xl border border-slate-200/80 bg-white/80 p-4 dark:border-white/10 dark:bg-white/[0.04]">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Next Payable Amount
              </p>
              <div className="flex items-baseline gap-2">
                <p className="font-heading text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
                  {formatINR(amount)}
                </p>
                {statusData?.wasCustomPrice && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/35 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                    Custom
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                30 Days · 0% Commission
              </p>
            </div>

            <div className="space-y-1 rounded-2xl border border-slate-200/80 bg-white/80 p-4 dark:border-white/10 dark:bg-white/[0.04]">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Expiry Date
              </p>
              <p className="pt-1 font-heading text-lg font-bold text-slate-900 tabular-nums dark:text-white">
                {expiresLabel}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Keep 100% of brand deals
              </p>
            </div>

            <div className="space-y-1 rounded-2xl border border-slate-200/80 bg-white/80 p-4 dark:border-white/10 dark:bg-white/[0.04]">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Renewal Notices
              </p>
              <p className="pt-1 font-heading text-lg font-bold text-slate-900 tabular-nums dark:text-white">
                {statusData?.renewalNotifications?.sentCount || 0} / 3 sent
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                this billing cycle
              </p>
            </div>
          </div>

          {statusData?.wasCustomPrice && customReason && (
            <div className="flex items-start gap-2.5 rounded-xl border border-violet-400/35 bg-violet-500/12 px-4 py-3 text-xs text-violet-800 dark:text-violet-200">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-500 dark:text-violet-300" />
              <span>
                <strong>Updated next-month rate ({formatINR(amount)}):</strong>{" "}
                {customReason}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <p className="max-w-md text-xs text-slate-500 dark:text-slate-400">
              Payable amount is calculated securely on the server. Renewing adds
              30 full days and restores your verified badge immediately.
            </p>

            <div className="flex flex-col items-stretch gap-2 sm:items-end">
              <button
                type="button"
                disabled={isBusy}
                onClick={handlePayClick}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-purple-500 px-6 text-sm font-semibold text-white shadow-lg shadow-indigo-500/30 transition-[transform,filter] duration-150 hover:-translate-y-0.5 hover:brightness-110 disabled:pointer-events-none disabled:opacity-65"
              >
                {isBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CreditCard className="h-4 w-4" />
                )}
                <span>{buttonLabel}</span>
              </button>

              <p className="inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Lock className="h-3 w-3 text-emerald-500 dark:text-emerald-400" />
                <span>Secured by Razorpay · UPI, Cards &amp; NetBanking</span>
              </p>
            </div>
          </div>
        </div>

        {/* Billing & Receipts History Table */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white/90 p-5 shadow-2xs sm:p-6 dark:border-white/[0.08] dark:bg-[#0F1422]/90">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
            <h2 className="font-heading text-lg font-semibold text-slate-900 dark:text-white">
              Billing &amp; Receipts History
            </h2>
          </div>

          {transactions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
              No monthly renewal receipts recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/[0.07]">
              <table className="w-full min-w-[660px] border-collapse text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Cycle</th>
                    <th className="px-4 py-3">Order ID</th>
                    <th className="px-4 py-3">Payment ID</th>
                    <th className="px-4 py-3">Amount Paid</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  {transactions.map((tx) => (
                    <tr
                      key={tx._id}
                      className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-slate-500 tabular-nums dark:text-slate-400">
                        {new Date(tx.paidAt || tx.createdAt).toLocaleDateString(
                          "en-IN",
                          {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          }
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800 tabular-nums dark:text-slate-200">
                        Cycle #{tx.billingCycleNumber}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {truncateId(tx.gatewayOrderId)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <CopyableId value={tx.gatewayPaymentId} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900 tabular-nums dark:text-white">
                        {formatINR(tx.amount)}
                        {tx.wasCustomPrice && (
                          <span className="ml-1.5 rounded-full border border-violet-400/35 bg-violet-500/12 px-1.5 py-0.5 text-[9.5px] font-semibold text-violet-700 dark:text-violet-300">
                            Custom
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {renderStatusPill(tx.status)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Explicit Test Mode Confirmation Modal (ONLY when SUBSCRIPTION_TEST_MODE=true) */}
      <Dialog
        open={Boolean(testOrder)}
        onOpenChange={(o) => !o && !isBusy && setTestOrder(null)}
      >
        <DialogContent className="border-slate-200 bg-white sm:max-w-md dark:border-white/15 dark:bg-[#111524]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-400" />
              Test Mode Checkout Confirmation
            </DialogTitle>
            <DialogDescription>
              Server created test order{" "}
              <code className="text-indigo-500 dark:text-indigo-300">
                {testOrder?.orderId}
              </code>{" "}
              for{" "}
              <strong className="text-foreground">
                {formatINR(testOrder?.amountInr ?? amount)}
              </strong>
              . Confirm to simulate verified payment (`pay_test_ok`).
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setTestOrder(null)}
              disabled={isBusy}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={isBusy}
              onClick={() =>
                completeVerification(
                  {
                    orderId: testOrder.orderId,
                    paymentId: "pay_test_ok",
                  },
                  Boolean(testOrder?.wasLockedOut)
                )
              }
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Confirm &amp; Activate ({formatINR(testOrder?.amountInr ?? amount)})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
