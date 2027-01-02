const CHECKOUT_SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";
const LOAD_TIMEOUT_MS = 20_000;
const LOAD_FAILED =
  "Razorpay's payment window could not be loaded. Check your connection and try again.";

let checkoutPromise;

function loadScript() {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      clearTimeout(timer);
      script.remove(); // one that failed never loads again: the next try needs a new one
      reject(new Error(LOAD_FAILED));
    };
    const timer = setTimeout(fail, LOAD_TIMEOUT_MS);

    script.addEventListener("error", fail, { once: true });
    script.addEventListener(
      "load",
      () => {
        if (!window.Razorpay) return fail();
        clearTimeout(timer);
        resolve(window.Razorpay);
      },
      { once: true },
    );
    script.src = CHECKOUT_SCRIPT;
    script.async = true;
    document.head.appendChild(script);
  });
}

// Loaded only at the checkout, keeping a third-party script out of the initial
// bundle and avoiding all window access during non-browser renders. A failed
// load is tried once more, and again with the next call.
export function loadRazorpayCheckout() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error("Razorpay Checkout requires a browser"));
  }

  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  checkoutPromise ??= loadScript()
    .catch(loadScript)
    .catch((error) => {
      checkoutPromise = undefined;
      throw error;
    });
  return checkoutPromise;
}
