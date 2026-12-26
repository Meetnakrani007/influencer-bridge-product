import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { cn } from "@/lib/utils";

export default function ThemeToggle({ compact = false, className }) {
  const { isDark, toggleTheme } = useTheme();

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
        title={isDark ? "Switch to Soft-Light" : "Switch to Studio Dark"}
        className={cn(
          "inline-flex size-9 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className
        )}
      >
        {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-indigo-500" />}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={cn(
        "flex w-full items-center justify-between rounded-xl border border-border bg-inset px-3 py-2 text-xs font-medium text-text-secondary transition-colors hover:bg-muted hover:text-foreground",
        className
      )}
    >
      <span className="flex items-center gap-2">
        {isDark ? (
          <Moon className="h-3.5 w-3.5 text-indigo-400" />
        ) : (
          <Sun className="h-3.5 w-3.5 text-amber-500" />
        )}
        <span>{isDark ? "Studio Dark" : "Soft-Light"}</span>
      </span>
      <span
        className={cn(
          "relative inline-flex h-5 w-9 items-center rounded-full border border-border transition-colors",
          isDark ? "bg-primary/80" : "bg-slate-300"
        )}
      >
        <span
          className={cn(
            "inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform",
            isDark ? "translate-x-4" : "translate-x-0.5"
          )}
        />
      </span>
    </button>
  );
}
