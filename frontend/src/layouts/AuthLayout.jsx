import { Link, Outlet, useLocation } from "react-router-dom";
import { ArrowLeft, Sparkles } from "lucide-react";
import ThemeToggle from "@/components/common/ThemeToggle";
import { cn } from "@/lib/utils";

export default function AuthLayout() {
  const { pathname } = useLocation();
  const isWide = pathname.startsWith("/influencer/register");

  return (
    <div className="relative flex min-h-screen flex-col overflow-y-auto bg-background px-4 pt-16 pb-10 text-foreground">
      {/* Pure background behind top bar (zero blue tint bleed) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -bottom-40 right-1/4 h-[340px] w-[480px] rounded-full bg-violet-500/8 blur-3xl dark:bg-violet-600/8" />
      </div>

      {/* Transparent Top Bar: Floating Back Pill + Theme Toggle */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between bg-transparent px-4 py-3 sm:px-6">
        <Link
          to="/"
          className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-3.5 py-2 text-sm font-medium text-slate-800 shadow-xs backdrop-blur-md transition-colors hover:bg-white dark:border-white/10 dark:bg-[#111528]/80 dark:text-slate-100 dark:hover:bg-[#171C36]/90"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Link>

        <div className="pointer-events-auto">
          <ThemeToggle
            compact
            className="border-slate-200/80 bg-white/80 shadow-xs backdrop-blur-md hover:bg-white dark:border-white/10 dark:bg-[#111528]/80 dark:hover:bg-[#171C36]/90"
          />
        </div>
      </header>

      {/* Safe Centered Logo + Auth Card (zero top clipping on short screens) */}
      <div
        className={cn(
          "relative z-10 mx-auto my-auto flex w-full flex-col items-center gap-6",
          isWide ? "max-w-2xl" : "max-w-lg"
        )}
      >
        <Link to="/" className="flex items-center gap-2.5">
          <span className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30">
            <Sparkles className="h-5 w-5" />
          </span>
          <span className="font-heading text-xl font-bold tracking-tight text-foreground">
            Influencer<span className="text-primary">Bridge</span>
          </span>
        </Link>

        <div className="w-full">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
