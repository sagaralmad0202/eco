import { ErrorType } from "../../services/http/errors";

const TITLES = {
  [ErrorType.OFFLINE]: "You're offline",
  [ErrorType.NETWORK]: "Can't reach the store",
  [ErrorType.TIMEOUT]: "This is taking too long",
  [ErrorType.SERVER]: "Something went wrong",
  [ErrorType.RATE_LIMITED]: "Slow down a little",
  [ErrorType.FORBIDDEN]: "Not available",
  [ErrorType.NOT_FOUND]: "Not found",
};

export function SlowNotice({ show, className = "" }) {
  if (!show) return null;
  return (
    <p role="status" aria-live="polite" className={`text-center text-sm text-neutral-500 dark:text-neutral-400 ${className}`}>
      Taking longer than usual…
    </p>
  );
}

/** Page/section error with Retry. Never shows raw server text. */
export function ErrorState({ error, onRetry, title, className = "" }) {
  if (!error) return null;
  return (
    <div role="alert" className={`text-center py-20 ${className}`}>
      <h2 className="text-[length:var(--type-2xl)] font-semibold mb-2">
        {title ?? TITLES[error.type] ?? "Something went wrong"}
      </h2>
      <p className="text-neutral-500 mb-6 max-w-md mx-auto">{error.userMessage}</p>
      {error.retryable && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center rounded-full bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 px-6 py-3 text-[length:var(--type-base)] font-medium hover:bg-neutral-800 transition-colors"
        >
          Retry
        </button>
      )}
      {error.requestId && error.type === ErrorType.SERVER && (
        // A short id the shopper can quote to support; matches the backend log line.
        <p className="mt-4 text-xs text-neutral-400">Reference: {String(error.requestId).slice(0, 8)}</p>
      )}
    </div>
  );
}

/**
 * loading → success → error, in one place.
 *   <RequestState loading={loading} isSlow={isSlow} error={error} onRetry={retry}
 *                 fallback={<Skeleton />}>{content}</RequestState>
 */
export default function RequestState({ loading, isSlow, error, onRetry, fallback = null, children }) {
  if (loading) {
    return (
      <>
        {fallback}
        <SlowNotice show={isSlow} className="mt-4" />
      </>
    );
  }
  if (error) return <ErrorState error={error} onRetry={onRetry} />;
  return children;
}
