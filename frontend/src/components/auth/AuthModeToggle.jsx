import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "@/context/ThemeContext";
import { cn } from "@/lib/utils";

/**
 * Shared full-width sliding frosted-glass oval toggle: Sign In | Create Account.
 */
export default function AuthModeToggle({
  active = "login",
  registerTo = "/join",
  loginTo = "/login",
  linkState,
  className,
}) {
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const [visualActive, setVisualActive] = useState(active);
  const timerRef = useRef(null);

  useEffect(() => {
    setVisualActive(active);
  }, [active]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleSelect = (target) => {
    if (target === visualActive) return;
    setVisualActive(target);
    if (timerRef.current) clearTimeout(timerRef.current);
    const dest = target === "register" ? registerTo : loginTo;
    timerRef.current = setTimeout(() => {
      navigate(dest, { state: linkState });
    }, 180);
  };

  const pillStyle = isDark
    ? {
        background:
          "linear-gradient(180deg, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.04) 100%)",
        borderColor: "rgba(255, 255, 255, 0.2)",
        boxShadow:
          "0 4px 14px rgba(99, 102, 241, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.28)",
      }
    : {
        background: "#FFFFFF",
        borderColor: "rgba(203, 213, 225, 0.9)",
        boxShadow: "0 1px 3px rgba(15, 23, 42, 0.08)",
      };

  return (
    <div
      role="tablist"
      aria-label="Authentication mode"
      className={cn(
        "relative isolate grid w-full grid-cols-2 rounded-full border p-1",
        isDark
          ? "border-white/10 bg-white/[0.04] shadow-[inset_0_1px_3px_rgba(0,0,0,0.45)]"
          : "border-slate-200 bg-slate-100 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)]",
        className
      )}
    >
      {/* Sliding Frosted-Glass Oval Indicator (always beneath text buttons) */}
      <span
        aria-hidden="true"
        style={pillStyle}
        className={cn(
          "pointer-events-none absolute inset-y-1 left-1 z-0 w-[calc(50%-0.25rem)] rounded-full border backdrop-blur-md transition-transform duration-300 ease-out",
          visualActive === "register" ? "translate-x-full" : "translate-x-0"
        )}
      />

      <button
        type="button"
        role="tab"
        aria-selected={visualActive === "login"}
        onClick={() => handleSelect("login")}
        className={cn(
          "relative z-10 h-9 rounded-full text-xs transition-colors duration-200 sm:text-sm",
          visualActive === "login"
            ? isDark
              ? "font-medium text-white"
              : "font-medium text-slate-900"
            : isDark
            ? "font-normal text-slate-400 hover:text-slate-200"
            : "font-normal text-slate-500 hover:text-slate-800"
        )}
      >
        Sign In
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={visualActive === "register"}
        onClick={() => handleSelect("register")}
        className={cn(
          "relative z-10 h-9 rounded-full text-xs transition-colors duration-200 sm:text-sm",
          visualActive === "register"
            ? isDark
              ? "font-medium text-white"
              : "font-medium text-slate-900"
            : isDark
            ? "font-normal text-slate-400 hover:text-slate-200"
            : "font-normal text-slate-500 hover:text-slate-800"
        )}
      >
        Create Account
      </button>
    </div>
  );
}
