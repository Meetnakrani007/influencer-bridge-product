import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import LegalFooter from "@/components/common/LegalFooter";

export default function RefundPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Home
      </Link>

      <div className="space-y-6 rounded-2xl border border-border bg-card p-6 sm:p-8">
        <div className="space-y-1 border-b border-border pb-4">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Cancellation &amp; Refund Policy
          </h1>
          <p className="text-xs text-muted-foreground">
            Last updated: December 2026
          </p>
        </div>

        <div className="space-y-5 text-sm leading-relaxed text-text-secondary">
          <section className="space-y-1.5">
            <h2 className="font-heading text-base font-semibold text-foreground">
              1. Monthly ₹999 Verified Creator Subscription Fee
            </h2>
            <p>
              Creator registration carries a monthly ₹999 verified listing
              subscription (30-day cycle, inclusive of applicable platform
              processing). Because your verified listing is activated immediately
              after payment confirmation, the fee is generally non-refundable once
              the profile is live.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-heading text-base font-semibold text-foreground">
              2. Failed or Duplicate Transactions
            </h2>
            <p>
              If ₹999 is debited from your bank/UPI account during a failed checkout
              or charged twice for the same registration, Razorpay automatically
              reverses failed charges within 5–7 business days. For duplicate
              charges, contact us with both payment IDs for a full refund.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-heading text-base font-semibold text-foreground">
              3. Refund Processing Timeline
            </h2>
            <p>
              Approved refunds are issued back to the original payment method within
              5–7 business days via Razorpay.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-heading text-base font-semibold text-foreground">
              4. Need Billing Help?
            </h2>
            <p>
              Reach our support team anytime through the{" "}
              <Link to="/contact" className="font-medium text-primary hover:underline">
                Contact page
              </Link>{" "}
              with your registered email and Razorpay Payment ID.
            </p>
          </section>
        </div>
      </div>

      <LegalFooter />
    </div>
  );
}
