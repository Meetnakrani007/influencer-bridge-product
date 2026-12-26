import { Link, Outlet, useLocation } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import ThemeToggle from "@/components/common/ThemeToggle";
import { cn } from "@/lib/utils";

function BrandMark({ compactOnMobile = false }) {
  return (
    <Link to="/" className="inline-flex items-center">
      <BrandLogo size="lg" showWordmark compactOnMobile={compactOnMobile} />
    </Link>
  );
}

export default function AuthLayout() {
  const { pathname, search } = useLocation();
  const roleParam = new URLSearchParams(search).get("role");
  const isJoinView =
    pathname === "/join" || (pathname === "/register" && !roleParam);
  const isWideForm =
    pathname.startsWith("/influencer/register") ||
    (pathname === "/register" && roleParam === "influencer");

  if (isJoinView) {
    return (
      <div className="flex min-h-screen flex-col overflow-y-auto bg-[#F1F5F9] text-slate-900 dark:bg-[#090B14] dark:text-white">
        {/* Clean 3-Slot Top Bar */}
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 pt-5 pb-3 sm:grid sm:grid-cols-3 sm:px-6">
          <div className="sm:justify-self-start">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-2 text-xs font-medium text-slate-700 backdrop-blur-md transition-colors hover:bg-white sm:gap-2 sm:px-4 sm:text-sm dark:border-white/15 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/[0.09]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Back to Home</span>
              <span className="sr-only sm:hidden">Back to Home</span>
            </Link>
          </div>

          <div className="whitespace-nowrap sm:justify-self-center">
            <BrandMark compactOnMobile />
          </div>

          <div className="sm:justify-self-end">
            <ThemeToggle
              compact
              className="rounded-full border-slate-200 bg-white/80 backdrop-blur-md hover:bg-white dark:border-white/15 dark:bg-white/[0.05] dark:hover:bg-white/[0.09]"
            />
          </div>
        </header>

        <main className="mx-auto my-auto flex w-full max-w-[920px] flex-col px-4 py-8 sm:px-6">
          <Outlet />
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col overflow-y-auto bg-[#F1F5F9] px-4 pt-16 pb-10 text-slate-900 dark:bg-[#090B14] dark:text-white">
      {/* Transparent Top Bar: Floating Back Pill + Theme Toggle */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between bg-transparent px-4 py-4 sm:px-6">
        <Link
          to="/"
          className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/80 px-3.5 py-2 text-xs font-medium text-slate-700 backdrop-blur-md transition-colors hover:bg-white sm:px-4 sm:text-sm dark:border-white/15 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/[0.09]"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Back to Home</span>
          <span className="sm:hidden">Home</span>
        </Link>

        <div className="pointer-events-auto">
          <ThemeToggle
            compact
            className="rounded-full border-slate-200 bg-white/80 backdrop-blur-md hover:bg-white dark:border-white/15 dark:bg-white/[0.05] dark:hover:bg-white/[0.09]"
          />
        </div>
      </header>

      {/* Flat Centered Logo + Auth Card (zero ambient blobs/fog) */}
      <div
        className={cn(
          "mx-auto my-auto flex w-full flex-col items-center gap-6",
          isWideForm ? "max-w-2xl" : "max-w-[460px]"
        )}
      >
        <BrandMark />

        <div className="w-full">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
