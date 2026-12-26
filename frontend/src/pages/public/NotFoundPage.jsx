import { Link } from "react-router-dom";
import { Compass, Home } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-16">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-border bg-card p-8 text-center">
        <p className="font-heading text-6xl font-extrabold tracking-tight text-primary/80 tabular-nums">
          404
        </p>
        <div className="space-y-1.5">
          <h1 className="font-heading text-2xl font-bold text-foreground">
            Page not found
          </h1>
          <p className="text-sm text-muted-foreground">
            The page you&apos;re looking for doesn&apos;t exist or may have moved.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link to="/" className={buttonVariants({ variant: "primary", size: "default" })}>
            <Home className="h-4 w-4" />
            Back to Home
          </Link>
          <Link
            to="/explore"
            className={buttonVariants({ variant: "outline", size: "default" })}
          >
            <Compass className="h-4 w-4" />
            Explore Creators
          </Link>
        </div>
      </div>
    </div>
  );
}
