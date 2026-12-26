import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * Subtle fade-up entrance wrapper for sections, cards, and panels.
 * Automatically disables transform motion when `prefers-reduced-motion` is active.
 */
export function FadeUp({
  children,
  className,
  delay = 0,
  duration = 0.24,
  y = 10,
  ...props
}) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return (
      <div className={className} {...props}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

/**
 * Staggered list container for creator cards and dashboard tiles.
 */
export function StaggerContainer({
  children,
  className,
  staggerDelay = 0.04,
  ...props
}) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return (
      <div className={className} {...props}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: staggerDelay,
          },
        },
      }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

/**
 * Interactive card wrapper with crisp hover lift and gentle press feedback.
 */
export function InteractiveCard({
  children,
  className,
  isSelected = false,
  ...props
}) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      variants={
        shouldReduceMotion
          ? undefined
          : {
              hidden: { opacity: 0, y: 8 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
              },
            }
      }
      whileHover={shouldReduceMotion ? undefined : { y: -2 }}
      whileTap={shouldReduceMotion ? undefined : { scale: 0.992 }}
      transition={{ duration: 0.16, ease: "easeOut" }}
      className={cn(
        "rounded-xl border bg-card text-card-foreground transition-colors",
        isSelected
          ? "border-primary bg-accent/40 shadow-sm ring-1 ring-primary/20"
          : "border-border hover:border-slate-300 hover:shadow-sm",
        className
      )}
      {...props}
    >
      {children}
    </motion.div>
  );
}
