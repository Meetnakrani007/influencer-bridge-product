import { Link } from "react-router-dom";
import {
  BadgeCheck,
  Clock,
  MessageSquare,
  Sparkles,
  ArrowLeft,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FadeUp } from "@/components/common/MotionPrimitives";

export default function InfluencerPreviewPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <FadeUp>
        <div className="mb-6">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/" className="gap-1.5 text-muted-foreground">
              <ArrowLeft className="h-4 w-4" />
              Back to Discover
            </Link>
          </Button>
        </div>

        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="space-y-3 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-primary/10 text-primary hover:bg-primary/15 border-0">
                Phase 7 Preview
              </Badge>
              <Badge variant="outline" className="text-xs">
                ₹999 / month Verified Onboarding
              </Badge>
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight sm:text-3xl">
              Join Influencer Bridge as a Verified Creator
            </CardTitle>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Creator self-onboarding with Razorpay ₹999 verification and the full
              Creator Studio is launching in Phase 7. Once live, you can list your
              profile once and get discovered by local businesses & promoters across
              India.
            </p>
          </CardHeader>

          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-background p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Sparkles className="h-4 w-4 text-primary" />
                  Multilingual AI Discovery
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Local brands search in English, Hindi, Gujarati, or Hinglish and
                  get matched to your city, niche, and promotion modes.
                </p>
              </div>

              <div className="rounded-xl border border-border bg-background p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <MessageSquare className="h-4 w-4 text-emerald-600" />
                  You Control Chat & Contacts
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Choose Instant Chat or After-Accept chat, and share only the
                  direct contact channels you prefer (WhatsApp, Email, IG DM).
                </p>
              </div>

              <div className="rounded-xl border border-border bg-background p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  Business-Only Safe Chat
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  24-hour anti-spam follow-up limits and automated moderation keep
                  your inbox strictly professional.
                </p>
              </div>

              <div className="rounded-xl border border-border bg-background p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Clock className="h-4 w-4 text-emerald-600" />
                  Dynamic Response Badges
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Earn high-trust response badges like “Typically responds within 2
                  hrs” automatically from your replies.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
              <div className="flex items-center gap-2.5 text-sm">
                <BadgeCheck className="h-5 w-5 text-primary shrink-0" />
                <span>
                  Want to browse creators or test the promoter experience right now?
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" asChild>
                  <Link to="/faqs">Read FAQs</Link>
                </Button>
                <Button size="sm" asChild>
                  <Link to="/">Explore Creators</Link>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </FadeUp>
    </div>
  );
}
