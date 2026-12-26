import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva } from "class-variance-authority";
import { cn } from "cn";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-transparent bg-clip-padding text-sm font-semibold whitespace-nowrap transition-all duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-gradient-to-b from-indigo-500 to-indigo-600 text-white shadow-[0_6px_18px_-6px_rgba(99,102,241,0.55)] hover:from-indigo-400 hover:to-indigo-500 dark:from-indigo-500 dark:to-indigo-600 dark:hover:from-indigo-400 dark:hover:to-indigo-500",
        primary:
          "bg-gradient-to-b from-indigo-500 to-indigo-600 text-white shadow-[0_8px_24px_-6px_rgba(99,102,241,0.6)] hover:from-indigo-400 hover:to-indigo-500",
        ai:
          "bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow-[0_8px_24px_-6px_rgba(139,92,246,0.55)] hover:from-indigo-400 hover:to-violet-500",
        whatsapp:
          "bg-emerald-600 text-white shadow-[0_6px_18px_-6px_rgba(16,185,129,0.5)] hover:bg-emerald-500 dark:bg-emerald-600 dark:hover:bg-emerald-500",
        outline:
          "border-border bg-card text-foreground hover:bg-muted hover:border-foreground/15 dark:bg-card dark:hover:bg-white/[0.06] dark:hover:border-white/15",
        secondary:
          "border border-border bg-secondary text-secondary-foreground hover:bg-secondary/80 dark:border-white/8 dark:bg-white/[0.06] dark:text-foreground dark:hover:bg-white/[0.1]",
        ghost:
          "text-muted-foreground hover:bg-muted hover:text-foreground dark:hover:bg-white/[0.06]",
        destructive:
          "bg-destructive/12 text-destructive border border-destructive/20 hover:bg-destructive/20 focus-visible:ring-destructive/40",
        link: "text-primary underline-offset-4 hover:underline p-0 h-auto",
      },
      size: {
        default: "h-9 px-3.5 text-sm",
        xs: "h-7 gap-1 rounded-lg px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 rounded-lg px-3 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 gap-2 rounded-xl px-5 text-sm",
        icon: "size-9 rounded-xl",
        "icon-xs": "size-7 rounded-lg",
        "icon-sm": "size-8 rounded-lg",
        "icon-lg": "size-10 rounded-xl",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

function Button({ className, variant = "default", size = "default", ...props }) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
