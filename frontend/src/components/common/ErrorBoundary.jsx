import { Component } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) {
      console.error("[ErrorBoundary]", error, info);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
          <div className="w-full max-w-md space-y-5 rounded-2xl border border-border bg-card p-8 text-center shadow-2xl">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-destructive/15 text-destructive">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-heading text-xl font-bold">
                Something went wrong
              </h1>
              <p className="text-xs leading-relaxed text-muted-foreground">
                An unexpected display error occurred. Refreshing the page usually
                fixes it right away.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.assign("/")}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary/90"
            >
              <RotateCcw className="h-4 w-4" />
              Reload Home
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
