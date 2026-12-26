import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import LegalFooter from "@/components/common/LegalFooter";

export default function PrivacyPage() {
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
            Privacy Policy
          </h1>
          <p className="text-xs text-muted-foreground">
            Last updated: December 2026
          </p>
        </div>

        <div className="space-y-5 text-sm leading-relaxed text-text-secondary">
          <section className="space-y-1.5">
            <h2 className="font-heading text-base font-semibold text-foreground">
              1. Information We Collect
            </h2>
            <p>
              We collect account information you provide (name, email, phone number,
              optional profile photo) and, for creators, public listing fields such
              as bio, city, state, social handles, follower counts, pricing, and
              chosen direct contact channels. We do NOT collect GPS coordinates.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-heading text-base font-semibold text-foreground">
              2. Payments &amp; Security
            </h2>
            <p>
              Listing fee payments are processed by Razorpay; we never store raw
              card, UPI, or bank credentials. Passwords are hashed with bcrypt, and
              optional Google Authenticator (2FA) secrets are encrypted at rest.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-heading text-base font-semibold text-foreground">
              3. Private Notes &amp; Messaging
            </h2>
            <p>
              Private collaboration statuses and notes saved by business users are
              never shared with creators. Harmful or abusive messages blocked by
              pre-save moderation are not stored in our database.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-heading text-base font-semibold text-foreground">
              4. Contact for Privacy Requests
            </h2>
            <p>
              To update or request deletion of your account data, visit our{" "}
              <Link to="/contact" className="font-medium text-primary hover:underline">
                Contact page
              </Link>{" "}
              or email support@influencerbridge.in.
            </p>
          </section>
        </div>
      </div>

      <LegalFooter />
    </div>
  );
}
