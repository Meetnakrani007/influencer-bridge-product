import { Link } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  Clock,
  MessageSquare,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { FadeUp } from "@/components/common/MotionPrimitives";

const PERKS = [
  { icon: Sparkles, text: "Discovered via BridgeBot in any language" },
  { icon: MessageSquare, text: "Instant or Accept-gated chat controls" },
  { icon: ShieldCheck, text: "24-hr anti-spam & moderated business inbox" },
  { icon: Clock, text: "Earn dynamic fast-reply trust badges" },
];

export default function InfluencerRegisterPlaceholder() {
  return (
    <FadeUp>
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xl shadow-black/10 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="ai">Phase 7 Preview</Badge>
          <Badge variant="success">One-time ₹999</Badge>
        </div>

        <div className="space-y-2">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            List your creator profile once
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Verified creator onboarding with Razorpay ₹999 checkout and the full
            Creator Studio launches in Phase 7. Get discovered by local businesses
            with zero commissions.
          </p>
        </div>

        <div className="space-y-2.5">
          {PERKS.map((perk) => {
            const Icon = perk.icon;
            return (
              <div
                key={perk.text}
                className="flex items-center gap-3 rounded-xl border border-border bg-inset px-3.5 py-2.5 text-xs font-medium text-text-secondary"
              >
                <Icon className="h-4 w-4 shrink-0 text-emerald-500" />
                <span>{perk.text}</span>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/8 px-3.5 py-2.5 text-xs text-text-secondary">
          <BadgeCheck className="h-4 w-4 shrink-0 text-primary" />
          <span>Already onboarded by an admin? Sign in directly below.</span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Link
            to="/explore"
            className={buttonVariants({ variant: "primary", size: "lg" })}
          >
            Explore Creators
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            to="/login"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            Sign In
          </Link>
        </div>
      </div>
    </FadeUp>
  );
}
