// Where an error is shown depends on what the user was doing:
//   • an action (add to cart, save)  → toast           — notifyError()
//   • a form field (422)             → inline message  — fieldErrorMap()
//   • a page or section load         → error state     — <RequestState> / <ErrorState>
//
// notifyError keys each toast by error type, so a burst of failures (five
// rails failing while offline) shows one toast, not five stacked ones.

import toast from "react-hot-toast";
import { ErrorType, normalizeError } from "./errors";

export function notifyError(thrown, { fallback } = {}) {
  const error = normalizeError(thrown);
  // Cancelled by the app (unmount, newer search). The offline banner already
  // says we're offline, so a toast would repeat it.
  if (error.type === ErrorType.CANCELLED || error.type === ErrorType.OFFLINE) return error;
  toast.error(error.userMessage || fallback, { id: `api-${error.type}` });
  return error;
}
