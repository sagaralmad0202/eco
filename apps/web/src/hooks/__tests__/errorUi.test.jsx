// Hooks and components on the UI side of the error flow.

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { useAsyncAction } from "../useAsyncAction";
import { useApiRequest } from "../useApiRequest";
import { useDebouncedValue } from "../useDebouncedValue";
import { useLatestRequest } from "../useLatestRequest";
import { useOnlineStatus } from "../useOnlineStatus";
import ErrorBoundary from "../../components/common/ErrorBoundary";
import RequestState from "../../components/common/RequestState";
import { ErrorType, normalizeError } from "../../services/http/errors";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("double-click submit", () => {
  function SubmitButton({ action }) {
    const { run, pending } = useAsyncAction(action);
    return (
      <button type="button" disabled={pending} onClick={() => run({ total: 499 })}>
        {pending ? "Placing order…" : "Place order"}
      </button>
    );
  }

  it("sends once however fast the user clicks, and re-enables afterwards", async () => {
    const gate = deferred();
    const placeOrder = vi.fn(() => gate.promise);
    render(<SubmitButton action={placeOrder} />);
    const button = screen.getByRole("button");

    // Three clicks in the same tick — before React can re-render `disabled`.
    act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
      fireEvent.click(button);
    });

    expect(placeOrder).toHaveBeenCalledTimes(1);
    expect(button).toHaveProperty("disabled", true);
    expect(button.textContent).toBe("Placing order…");

    await act(async () => gate.resolve({ id: "o1" }));
    expect(button).toHaveProperty("disabled", false);
  });

  it("clears pending in finally when the request fails, and returns a normalized error", async () => {
    const { result } = renderHook(() =>
      useAsyncAction(() => Promise.reject({ response: { status: 422, data: { details: [] } }, config: {} })),
    );
    let outcome;
    await act(async () => {
      outcome = await result.current.run();
    });
    expect(outcome.ok).toBe(false);
    expect(outcome.error.type).toBe(ErrorType.VALIDATION);
    expect(result.current.pending).toBe(false);
  });
});

describe("useApiRequest: loading → success → error", () => {
  it("goes loading → success", async () => {
    const { result } = renderHook(() => useApiRequest("k", async () => ({ name: "Linen shirt" })));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual({ name: "Linen shirt" });
    expect(result.current.error).toBeNull();
  });

  it("goes loading → error, then Retry → success", async () => {
    let attempt = 0;
    const fetcher = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) throw { response: { status: 503, data: {} }, config: {} };
      return "ok";
    });
    const { result } = renderHook(() => useApiRequest("k", fetcher));

    await waitFor(() => expect(result.current.error?.type).toBe(ErrorType.SERVER));
    expect(result.current.loading).toBe(false);

    act(() => result.current.retry());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.data).toBe("ok"));
  });

  it("aborts the previous request when the key changes", async () => {
    const signals = [];
    const fetcher = ({ signal }) => {
      signals.push(signal);
      return new Promise(() => {});
    };
    const { rerender } = renderHook(({ k }) => useApiRequest(k, fetcher), { initialProps: { k: "a" } });
    await waitFor(() => expect(signals).toHaveLength(1));
    rerender({ k: "b" });
    await waitFor(() => expect(signals).toHaveLength(2));
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);
  });

  it("flags a slow request after 3 seconds", async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useApiRequest("slow", () => new Promise(() => {})));
    expect(result.current.isSlow).toBe(false);
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    expect(result.current.isSlow).toBe(true);
  });
});

describe("RequestState", () => {
  it("shows 'Taking longer than usual…' while slow, and Retry on a retryable error", () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <RequestState loading isSlow fallback={<p>skeleton</p>} onRetry={onRetry}>
        content
      </RequestState>,
    );
    expect(screen.getByText("Taking longer than usual…")).toBeTruthy();

    const timeout = normalizeError({ code: "ECONNABORTED", config: {} });
    rerender(<RequestState loading={false} error={timeout} onRetry={onRetry}>content</RequestState>);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe("search: debounce + cancel previous", () => {
  it("debounces input by 300ms", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ v }) => useDebouncedValue(v), { initialProps: { v: "j" } });
    rerender({ v: "ja" });
    rerender({ v: "jac" });
    act(() => vi.advanceTimersByTime(299));
    expect(result.current).toBe("j");
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe("jac");
  });

  it("aborts the previous search when a new one starts", () => {
    const { result } = renderHook(() => useLatestRequest());
    const seen = [];
    result.current((signal) => seen.push(signal));
    result.current((signal) => seen.push(signal));
    expect(seen[0].aborted).toBe(true);
    expect(seen[1].aborted).toBe(false);
  });
});

describe("useOnlineStatus", () => {
  it("follows the browser's online/offline events", () => {
    const set = (value) => {
      Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => value });
      window.dispatchEvent(new Event(value ? "online" : "offline"));
    };
    set(true);
    const { result } = renderHook(() => useOnlineStatus());
    expect(result.current).toBe(true);
    act(() => set(false));
    expect(result.current).toBe(false);
    act(() => set(true));
    expect(result.current).toBe(true);
  });
});

describe("ErrorBoundary", () => {
  function Boom() {
    throw new Error("render crash");
  }

  it("contains a crash to its subtree and resets when the route changes", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender } = render(
      <>
        <p>header still here</p>
        <ErrorBoundary resetKey="/products/a">
          <Boom />
        </ErrorBoundary>
      </>,
    );
    expect(screen.getByText("header still here")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toMatch(/Something went wrong on this page/);
    expect(screen.queryByText(/render crash/)).toBeNull(); // no raw error text

    rerender(
      <>
        <p>header still here</p>
        <ErrorBoundary resetKey="/shop">
          <p>shop page</p>
        </ErrorBoundary>
      </>,
    );
    expect(screen.getByText("shop page")).toBeTruthy();
  });
});
