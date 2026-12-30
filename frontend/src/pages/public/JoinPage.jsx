import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Briefcase, Check, Sparkles } from "lucide-react";

const BUSINESS_FEATURES = [
  "Discover verified creators across India",
  "Send campaign briefs & save shortlists",
  "Direct 1-on-1 business chat",
  "Zero platform fees",
];

const CREATOR_FEATURES = [
  "Verified profile discovered across India (30-day cycle)",
  "0% commission on every brand deal",
  "Insights page to track approaches & logged deals",
  "Instant Chat or Accept-gated inbox control",
  "Auto-unverified & hidden if not renewed on expiry",
];

export default function JoinPage() {
  const location = useLocation();

  return (
    <div className="mx-auto w-full max-w-[880px] space-y-10 py-2">
      {/* Header */}
      <div className="space-y-3 text-center">
        <h1 className="font-heading text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          Choose how you want to join
        </h1>
        <p className="text-sm text-slate-600 sm:text-base dark:text-slate-400">
          Select your role on InfluencerBridge to get started.
        </p>
      </div>

      {/* Equal-Height Plan Cards */}
      <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2">
        {/* Left Card — User / Business (Free) */}
        <section className="relative flex h-full flex-col space-y-6 overflow-hidden rounded-3xl border border-slate-200 bg-white p-8 shadow-sm before:pointer-events-none before:absolute before:inset-x-10 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-white/30 before:to-transparent dark:border-white/10 dark:bg-white/[0.03] dark:shadow-none dark:backdrop-blur-xl">
          <div className="flex items-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:border-white/12 dark:bg-white/[0.06] dark:text-slate-300">
              <Briefcase className="h-3 w-3 shrink-0" />
              <span>For Brands &amp; Businesses</span>
            </span>
          </div>

          <div className="space-y-1.5">
            <h2 className="font-heading text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              User / Business
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Hire creators and send campaign briefs directly.
            </p>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="font-heading text-5xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
              ₹0
            </span>
            <span className="text-sm text-slate-500 dark:text-slate-400">
              / forever
            </span>
          </div>

          <Link
            to="/register?role=business"
            state={location.state}
            className="flex h-12 w-full items-center justify-center rounded-full border border-slate-300 bg-slate-900/[0.06] px-5 text-sm font-semibold text-slate-900 transition-[transform,background-color] duration-150 hover:-translate-y-0.5 hover:bg-slate-900/[0.1] dark:border-white/20 dark:bg-transparent dark:bg-gradient-to-b dark:from-white/[0.14] dark:to-white/[0.05] dark:text-white dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] dark:hover:from-white/[0.18] dark:hover:to-white/[0.08]"
          >
            Continue for Free
          </Link>

          <div className="border-t border-slate-200 dark:border-white/10" />

          <div className="space-y-4">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              What&apos;s included:
            </p>
            <ul className="space-y-3.5">
              {BUSINESS_FEATURES.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-sm text-slate-600 dark:text-slate-300"
                >
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                    <Check className="h-3 w-3" strokeWidth={2.5} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Right Card — Influencer / Creator (Highlighted Hero Card) */}
        <section className="relative flex h-full flex-col space-y-6 overflow-hidden rounded-3xl border border-indigo-400/60 bg-gradient-to-b from-indigo-50/70 via-white to-white p-8 shadow-[0_12px_40px_rgba(99,102,241,0.14)] before:pointer-events-none before:absolute before:inset-x-10 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-indigo-400/80 before:to-transparent dark:border-indigo-500/60 dark:from-indigo-500/[0.09] dark:via-[#111524] dark:to-[#0E1220] dark:shadow-[0_0_40px_rgba(99,102,241,0.14)] dark:backdrop-blur-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              For Creators &amp; Influencers
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-md shadow-indigo-500/30">
              <Sparkles className="h-3 w-3 shrink-0" />
              <span>Monthly Pass</span>
            </span>
          </div>

          <div className="space-y-1.5">
            <h2 className="font-heading text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Influencer / Creator
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Get discovered by brands directly with 0% commission.
            </p>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="font-heading text-5xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
              ₹999
            </span>
            <span className="text-sm text-slate-500 dark:text-slate-400">
              / month
            </span>
          </div>

          <Link
            to="/register?role=influencer"
            state={location.state}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 px-5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/30 transition-[transform,filter] duration-150 hover:-translate-y-0.5 hover:from-indigo-400 hover:to-violet-400"
          >
            <span>Continue to Creator Registration</span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </Link>

          <div className="border-t border-slate-200 dark:border-white/10" />

          <div className="space-y-4">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              With Creator Listing, unlock:
            </p>
            <ul className="space-y-3.5">
              {CREATOR_FEATURES.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-sm text-slate-600 dark:text-slate-300"
                >
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300">
                    <Check className="h-3 w-3" strokeWidth={2.5} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {/* Footer */}
      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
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
  );
}
