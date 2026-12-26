import { Link } from "react-router-dom";
import { ArrowLeft, Clock, Mail, MapPin } from "lucide-react";
import LegalFooter from "@/components/common/LegalFooter";

export default function ContactPage() {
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
            Contact Us
          </h1>
          <p className="text-xs text-muted-foreground">
            Questions about creator listings, ₹999 payments, or platform safety?
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-inset p-4 space-y-1.5">
            <Mail className="h-5 w-5 text-primary" />
            <p className="text-xs font-semibold text-foreground">Support Email</p>
            <a
              href="mailto:support@influencerbridge.in"
              className="block truncate text-xs text-primary hover:underline"
            >
              support@influencerbridge.in
            </a>
          </div>

          <div className="rounded-xl border border-border bg-inset p-4 space-y-1.5">
            <Clock className="h-5 w-5 text-emerald-500" />
            <p className="text-xs font-semibold text-foreground">Support Hours</p>
            <p className="text-xs text-muted-foreground">
              Mon–Sat, 10:00 AM – 7:00 PM IST
            </p>
          </div>

          <div className="rounded-xl border border-border bg-inset p-4 space-y-1.5">
            <MapPin className="h-5 w-5 text-violet-400" />
            <p className="text-xs font-semibold text-foreground">Operating Base</p>
            <p className="text-xs text-muted-foreground">Surat, Gujarat, India</p>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          For payment-related queries, please include your registered email address
          and Razorpay Payment ID so we can resolve your request within 24–48
          business hours.
        </p>
      </div>

      <LegalFooter />
    </div>
  );
}
