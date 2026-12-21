import { Component } from "react";

// A lazy route chunk that 404s after a deploy throws this; reloading fetches
// the new build, so the fallback offers Reload instead of Try again.
function isChunkLoadError(error) {
  const text = `${error?.name ?? ""} ${error?.message ?? ""}`;
  return /ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed/i.test(text);
}

/**
 * Catches render errors below it so one broken page doesn't blank the app.
 * `resetKey` (the pathname) clears the error when the user navigates away,
 * so the next page renders normally. Error boundaries must be classes:
 * there is no hook equivalent of componentDidCatch.
 *
 * It does NOT catch errors in event handlers or promises — those are
 * handled by the API client + notifyError, by design.
 */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Hook point for Sentry/LogRocket. Never rendered to the user.
    console.error("[ErrorBoundary]", error, info?.componentStack);
  }

  componentDidUpdate(prevProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (this.props.fallback) return this.props.fallback({ error, reset: this.reset });

    const stale = isChunkLoadError(error);
    return (
      <div role="alert" className="min-h-[60vh] flex items-center justify-center px-4 bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-200">
        <div className="text-center max-w-md">
          <h1 className="text-[length:var(--type-2xl)] font-semibold mb-2">
            {stale ? "A new version is available" : "Something went wrong on this page"}
          </h1>
          <p className="text-neutral-500 mb-6">
            {stale
              ? "Reload to get the latest version of the store."
              : "The rest of the store is fine. Try again, or head back to the home page."}
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={stale ? () => window.location.reload() : this.reset}
              className="inline-flex items-center justify-center rounded-full bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 px-6 py-3 font-medium hover:bg-neutral-800 transition-colors"
            >
              {stale ? "Reload" : "Try again"}
            </button>
            <a href="/" className="inline-flex items-center justify-center rounded-full border border-neutral-300 px-6 py-3 font-medium hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800">
              Home
            </a>
          </div>
        </div>
      </div>
    );
  }
}
