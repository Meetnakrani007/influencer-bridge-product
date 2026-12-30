import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import LegalFooter from "@/components/common/LegalFooter";

export default function TermsPage() {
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
            Terms &amp; Conditions
          </h1>
          <p className="text-xs text-muted-foreground">
            Last updated: December 2026
          </p>
        </div>

        <div className="space-y-5 text-sm leading-relaxed text-text-secondary">
          <section className="space-y-1.5">
            <h2 className="font-heading text-base font-semibold text-foreground">
              1. Marketplace Role
            </h2>
            <p>
              InfluencerBridge connects businesses and event promoters directly with
              independent creators and influencers across India. We do not act as a
              talent agency or charge commission on promotion deals negotiated
              between users and creators.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-heading text-base font-semibold text-foreground">
              2. Account &amp; Listing Eligibility
            </h2>
            <p>
              Business accounts are free. Public creator self-registration requires
              a monthly ₹999 verified listing subscription processed securely through
              Razorpay. You agree to provide accurate identity, reach, pricing, and
              contact details.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-heading text-base font-semibold text-foreground">
              3. Business-Only Conduct &amp; Moderation
            </h2>
            <p>
              In-app messaging is strictly for professional campaign discussions.
              Abusive, threatening, explicit, or fraudulent messages are blocked
              automatically and may result in permanent deletion, moderation strikes,
              or chat suspension after 3 strikes.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-heading text-base font-semibold text-foreground">
              4. Campaign Agreements &amp; Liability
            </h2>
            <p>
              Deliverables, timelines, and campaign fees agreed between a business
              and a creator are their direct responsibility. InfluencerBridge is not
              liable for off-platform payments, missed shoots, or disputes between
              independent parties.
            </p>
          </section>

          <section className="space-y-1.5">
            <h2 className="font-heading text-base font-semibold text-foreground">
              5. Account Suspension
            </h2>
            <p>
              We reserve the right to suspend listings that impersonate another
              person, inflate follower metrics fraudulently, or repeatedly violate
              safety guidelines.
            </p>
          </section>
        </div>
      </div>

      <LegalFooter />
    </div>
  );
}
