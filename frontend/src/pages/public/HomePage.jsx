import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowRight,
  Bot,
  Compass,
  LogIn,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { searchService } from "@/services/search.service";
import { collaborationService } from "@/services/collaboration.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import CreatorCard from "@/components/cards/CreatorCard";
import { FadeUp } from "@/components/common/MotionPrimitives";
import LegalFooter from "@/components/common/LegalFooter";

const HOW_IT_WORKS = [
  {
    step: "01",
    icon: Search,
    title: "Discover Locally",
    desc: "Browse verified creators across Indian cities or ask BridgeBot in your own language.",
  },
  {
    step: "02",
    icon: MessageCircle,
    title: "1-Click Direct Contact",
    desc: "Reach creators immediately via WhatsApp, Call, Email, or Instagram DM — zero agency middlemen.",
  },
  {
    step: "03",
    icon: ShieldCheck,
    title: "Safe Business Chat",
    desc: "Send campaign briefs, track replies with private notes, and chat inside a moderated workspace.",
  },
];

export default function HomePage() {
  const { isAuthenticated } = useAuth();
  const [featured, setFeatured] = useState([]);
  const [totalCount, setTotalCount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savedIds, setSavedIds] = useState(new Set());

  useEffect(() => {
    let active = true;
    setLoading(true);
    searchService
      .filterSearch({ limit: 6, sortBy: "followers_desc" })
      .then((data) => {
        if (!active) return;
        setFeatured(data?.items || []);
        setTotalCount(data?.pagination?.totalItems ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    if (isAuthenticated) {
      collaborationService
        .listSaved({ page: 1, limit: 50 })
        .then((data) => {
          if (!active) return;
          setSavedIds(
            new Set(
              (data?.items || [])
                .map((e) => e?.influencer?._id || e?._id)
                .filter(Boolean)
            )
          );
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const handleToggleSave = async (influencerId) => {
    if (!isAuthenticated) {
      toast("Log in to bookmark creators");
      return;
    }
    const wasSaved = savedIds.has(influencerId);
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (wasSaved) next.delete(influencerId);
      else next.add(influencerId);
      return next;
    });
    try {
      const res = await collaborationService.toggleSaved(influencerId);
      window.dispatchEvent(new CustomEvent("ib:saved-updated"));
      toast.success(res?.saved ? "Creator saved" : "Removed from saved");
    } catch (err) {
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (wasSaved) next.add(influencerId);
        else next.delete(influencerId);
        return next;
      });
      toast.error(getApiErrorMessage(err, "Could not update bookmark"));
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 space-y-12">
      {/* Hero Banner */}
      <FadeUp>
        <section className="relative overflow-hidden rounded-3xl border border-border bg-card px-6 py-12 sm:px-12 sm:py-16">
          <div className="pointer-events-none absolute -top-24 -right-20 h-72 w-72 rounded-full bg-indigo-500/18 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-12 h-64 w-64 rounded-full bg-violet-500/14 blur-3xl" />

          <div className="relative z-10 max-w-2xl space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/25 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-primary dark:text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {totalCount
                  ? `${totalCount.toLocaleString("en-IN")} active creators across India`
                  : "Local-first creator marketplace"}
              </span>
            </div>

            <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-5xl sm:leading-[1.1]">
              Hire verified local creators in under 60 seconds.
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Transparent starting prices, verified reach, and instant WhatsApp
              or moderated in-app outreach — built for Indian businesses & brands.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/explore"
                className={buttonVariants({ variant: "primary", size: "lg" })}
              >
                <Compass className="h-4 w-4" />
                Explore All Creators
              </Link>
              <Link
                to="/bot"
                className={buttonVariants({ variant: "ai", size: "lg" })}
              >
                <Bot className="h-4 w-4" />
                Ask BridgeBot
              </Link>
            </div>

            {/* Clear Auth Row (Logged out only) */}
            {!isAuthenticated && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/80 pt-4 text-xs text-muted-foreground">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 font-semibold text-foreground transition-colors hover:text-primary"
                >
                  <LogIn className="h-3.5 w-3.5 text-primary" />
                  Log In
                </Link>
                <span className="text-border">•</span>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 font-semibold text-foreground transition-colors hover:text-primary"
                >
                  <UserPlus className="h-3.5 w-3.5 text-emerald-500" />
                  Create Free Account
                </Link>
                <span className="text-border">•</span>
                <Link
                  to="/register?role=influencer"
                  className="inline-flex items-center gap-1.5 font-semibold text-primary transition-colors hover:underline dark:text-indigo-300"
                >
                  Join as Creator (₹999)
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            )}
          </div>
        </section>
      </FadeUp>

      {/* Featured Creators */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-heading text-xl font-semibold tracking-tight text-foreground">
              Featured Creators
            </h2>
            <p className="text-sm text-muted-foreground">
              Top-reach influencers ready for store visits & online campaigns.
            </p>
          </div>
          <Link
            to="/explore"
            className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:underline"
          >
            View All
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl border border-border bg-card p-5 space-y-4"
              >
                <div className="flex items-center gap-3">
                  <Skeleton className="h-13 w-13 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Skeleton className="h-5 w-16 rounded-full" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
                <Skeleton className="h-12 w-full" />
              </div>
            ))}
          </div>
        ) : featured.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
            No active creators found yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((inf) => (
              <CreatorCard
                key={inf._id}
                influencer={inf}
                isSaved={savedIds.has(inf._id)}
                onToggleSave={handleToggleSave}
              />
            ))}
          </div>
        )}
      </section>

      {/* 3-Step How It Works */}
      <section className="space-y-5">
        <div className="space-y-1">
          <h2 className="font-heading text-xl font-semibold tracking-tight text-foreground">
            How It Works
          </h2>
          <p className="text-sm text-muted-foreground">
            Simple, direct collaboration with zero clutter.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {HOW_IT_WORKS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="rounded-2xl border border-border bg-card p-6 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-primary/12 text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-heading text-xs font-bold tracking-widest text-muted-foreground">
                    {item.step}
                  </span>
                </div>
                <h3 className="font-heading text-base font-semibold text-foreground">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <LegalFooter />
    </div>
  );
}
