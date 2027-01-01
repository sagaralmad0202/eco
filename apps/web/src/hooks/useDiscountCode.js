import { useCallback, useEffect, useRef, useState } from "react";
import orderApi from "../services/orderApi";
import { ErrorType, normalizeError } from "../services/http/errors";

// A little longer than the wait before a changed quantity is sent
// (QUANTITY_DEBOUNCE_MS), so the server knows the new bag first.
const REPRICE_AFTER_MS = 400;
const TRIES = 3;

/**
 * The discount code at checkout. Apply asks the server what the bag costs with
 * the code, so the total on the page is the one that will be charged. When the
 * bag changes, it is priced again.
 *
 * @param {object} options
 * @param {{code: string, quote: object}|null} options.initial  A code that was applied before a reload.
 * @param {string} options.subtotal  The bag's subtotal on the page, as the server writes it.
 */
export function useDiscountCode({ initial, subtotal, flushPendingUpdates, refreshCart }) {
  const [input, setInput] = useState(initial?.code ?? "");
  // `quote` is null for a code that the server will only check with the order.
  const [applied, setApplied] = useState(initial);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const [isChecking, setIsChecking] = useState(false);
  const refused = useRef(null); // the last code that the server turned down
  const lastCheck = useRef(0);
  const tries = useRef({ subtotal: null, count: 0 });
  const subtotalNow = useRef(subtotal);
  useEffect(() => {
    subtotalNow.current = subtotal;
  }, [subtotal]);

  /** Resolves with { ok, code }: the code to place the order with, if any. */
  const check = useCallback(
    async (code, { isRepricing = false } = {}) => {
      const number = (lastCheck.current += 1);
      const isOutdated = () => number !== lastCheck.current;
      setIsChecking(true);
      setError(null);
      setNote(null);
      try {
        // The server prices the bag it has, so a quantity changed just now has to be there.
        await flushPendingUpdates();
        const { data } = await orderApi.quote(code);
        if (isOutdated()) return { ok: false };
        // A price or the stock changed since the bag was loaded.
        if (data.subtotal !== subtotalNow.current) refreshCart();

        if (data.couponCode !== code) {
          setApplied(null);
          setInput("");
          setNote(`The ${data.couponCode} offer already takes off more than ${code}.`);
          return { ok: true };
        }
        setApplied({ code, quote: data });
        setInput(code);
        return { ok: true, code };
      } catch (thrown) {
        if (isOutdated()) return { ok: false };
        const failure = normalizeError(thrown);
        // A server without this check yet, or a bag that changed while the
        // network is away: the order itself still checks the code.
        if (failure.type === ErrorType.NOT_FOUND || (isRepricing && failure.type !== ErrorType.VALIDATION)) {
          setApplied({ code, quote: null });
          return { ok: true, code };
        }
        if (failure.type === ErrorType.VALIDATION) refused.current = code;
        setApplied(null);
        setError(failure.userMessage);
        return { ok: false };
      } finally {
        if (!isOutdated()) setIsChecking(false);
      }
    },
    [flushPendingUpdates, refreshCart],
  );

  const code = applied?.code;
  const quote = applied?.quote ?? null;
  // An empty bag has no price: everything in it was just bought.
  const isOutOfDate = quote !== null && quote.subtotal !== subtotal && Number(subtotal) > 0;
  useEffect(() => {
    if (!isOutOfDate) return undefined;
    if (tries.current.subtotal !== subtotal) tries.current = { subtotal, count: 0 };
    if (tries.current.count >= TRIES) return undefined;
    const timer = setTimeout(() => {
      tries.current.count += 1;
      check(code, { isRepricing: true });
    }, REPRICE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [check, code, isOutOfDate, quote, subtotal]);

  const change = (text) => {
    setInput(text);
    setError(null);
    setNote(null);
  };

  const remove = () => {
    lastCheck.current += 1; // an answer still on its way no longer counts
    setIsChecking(false);
    setApplied(null);
    change("");
  };

  const apply = async () => {
    const typed = input.trim().toUpperCase();
    if (!typed) {
      setError("Enter a discount code.");
      return { ok: false };
    }
    return check(typed);
  };

  /**
   * For Pay: a code that was typed but not applied is checked first. One that was
   * refused before the customer pressed Pay is left out, like in the total they see.
   */
  const codeForOrder = async () => {
    if (applied) return { ok: true, code: applied.code };
    const typed = input.trim().toUpperCase();
    return typed && typed !== refused.current ? check(typed) : { ok: true };
  };

  return { input, change, apply, remove, codeForOrder, code, quote, isOutOfDate, isChecking, error, note };
}

export default useDiscountCode;
