import { cn } from "@/lib/utils";

const SIZE_CLASSES = {
  xs: "size-6",
  sm: "size-8",
  md: "size-9",
  lg: "size-10",
  xl: "size-14",
};

const COMPACT_SIZE_CLASSES = {
  xs: "size-5 sm:size-6",
  sm: "size-7 sm:size-8",
  md: "size-8 sm:size-9",
  lg: "size-8 sm:size-10",
  xl: "size-12 sm:size-14",
};

/**
 * Official InfluencerBridge circular "IB" bridge brand mark.
 */
export default function BrandLogo({
  size = "md",
  showWordmark = false,
  compactOnMobile = false,
  className,
  iconClassName,
  wordmarkClassName,
}) {
  const sizeCls = compactOnMobile
    ? COMPACT_SIZE_CLASSES[size] || COMPACT_SIZE_CLASSES.md
    : SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5", compactOnMobile && "gap-2 sm:gap-2.5", className)}>
      <span
        className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#090D16] ring-1 ring-indigo-400/35 shadow-md shadow-indigo-500/20",
          sizeCls,
          iconClassName
        )}
      >
        <img
          src="/logo.png"
          alt="InfluencerBridge"
          className="h-full w-full rounded-full object-contain"
        />
      </span>

      {showWordmark && (
        <span
          className={cn(
            "truncate whitespace-nowrap font-heading font-bold tracking-tight text-slate-900 dark:text-white",
            size === "lg"
              ? compactOnMobile
                ? "text-base sm:text-xl"
                : "text-xl"
              : size === "xl"
              ? "text-2xl"
              : "text-base",
            wordmarkClassName
          )}
        >
          Influencer
          <span className="text-indigo-600 dark:text-indigo-400">Bridge</span>
        </span>
      )}
    </span>
  );
}
