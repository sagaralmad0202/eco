import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import addressApi from "../../services/addressApi";

// Field order matters: the first invalid field (in this order) gets focus.
const FIELD_ORDER = ["fullName", "phone", "line1", "line2", "postalCode", "city", "state"];

const INDIAN_STATES = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

const emptyForm = (d) => ({
  fullName: d?.fullName || "",
  phone: d?.phone || "",
  line1: d?.line1 || "",
  line2: d?.line2 || "",
  city: d?.city || "",
  state: d?.state || "",
  postalCode: d?.postalCode || "",
  country: d?.country || "IN",
  type: d?.type || "SHIPPING",
  isDefault: d?.isDefault ?? false,
});

const SPINNER = (
  <span
    aria-hidden="true"
    className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white dark:border-neutral-900/30 dark:border-t-neutral-900"
  />
);

const CHECK = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m5 12 5 5 9-10" />
  </svg>
);

const CHEVRON = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="pointer-events-none shrink-0 text-[#696764] dark:text-neutral-400">
    <path d="m6 9 6 6 6-6" />
  </svg>
);

function Field({ id, label, optional, error, children }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm leading-5 font-medium text-[#111111] dark:text-white">
        {label}
        {optional ? (
          <span className="font-normal text-[#585653] dark:text-neutral-400"> (optional)</span>
        ) : null}
      </label>
      <div className="flex flex-col gap-1">
        <div
          className={[
            "flex h-[52px] items-center gap-3 rounded-[14px] px-4 transition-colors",
            "bg-white group-disabled:bg-[#F1EFEA] dark:bg-neutral-900 dark:group-disabled:bg-neutral-800",
            error
              ? "border-[1.5px] border-[#C01323] dark:border-red-400"
              : "border border-[#D3D0CA] focus-within:border-[1.5px] focus-within:border-blue-500 dark:border-neutral-700 dark:focus-within:border-blue-400",
          ].join(" ")}
        >
          {children}
        </div>
        {error ? (
          <span id={`${id}-error`} role="alert" className="text-xs leading-[17px] text-[#C01323] dark:text-red-400">
            {error}
          </span>
        ) : null}
      </div>
    </div>
  );
}

const inputCls =
  "min-w-0 flex-1 border-0 bg-transparent p-0 text-base text-[#111111] shadow-none outline-none ring-0 placeholder:text-[#696764] focus:outline-none focus:ring-0 dark:text-white dark:placeholder:text-neutral-500";
const selectCls = `${inputCls} h-full cursor-pointer appearance-none`;

export default function AddAddressModal({ isOpen, onClose, onSuccess, defaultValues = null }) {
  const [form, setForm] = useState(() => emptyForm(defaultValues));
  const [errors, setErrors] = useState({});
  const [phase, setPhase] = useState("idle"); // idle | saving | saved
  const [serverError, setServerError] = useState(null);
  const formRef = useRef(null);
  const savedTimer = useRef(null);

  const busy = phase !== "idle";

  useEffect(() => () => clearTimeout(savedTimer.current), []);

  // Close on Escape and lock body scroll
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, busy]);

  // Reset the form each time the modal opens (adjust state during render,
  // not in an effect: https://react.dev/learn/you-might-not-need-an-effect).
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setForm(emptyForm(defaultValues));
      setErrors({});
      setServerError(null);
      setPhase("idle");
    }
  }

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
    if (serverError) setServerError(null);
  };

  // Rules mirror backend/src/middleware/validators/address.validators.js
  const validate = () => {
    const e = {};
    const fullName = form.fullName.trim();
    const phone = form.phone.replace(/\D/g, "").slice(-10);
    const line1 = form.line1.trim();
    const city = form.city.trim();
    const postalCode = form.postalCode.trim();

    if (fullName.length < 2) e.fullName = "Enter the name of the person receiving the order.";
    else if (fullName.length > 100) e.fullName = "Name can be at most 100 characters.";

    if (!/^[6-9]\d{9}$/.test(phone)) e.phone = "Enter a 10-digit mobile number.";

    if (line1.length < 5) e.line1 = "Enter your house number and street.";
    else if (line1.length > 200) e.line1 = "Address can be at most 200 characters.";

    if (form.line2 && form.line2.length > 200) e.line2 = "Landmark can be at most 200 characters.";

    if (!/^[1-9]\d{5}$/.test(postalCode)) e.postalCode = "Enter a 6-digit PIN code.";

    if (city.length < 2) e.city = "Enter your city.";
    else if (city.length > 100) e.city = "City can be at most 100 characters.";

    if (!form.state.trim()) e.state = "Choose a state.";

    return e;
  };

  const focusFirstError = (errs) => {
    const first = FIELD_ORDER.find((k) => errs[k]);
    const el = first && formRef.current?.elements[first];
    if (el?.focus) el.focus();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;

    const errs = validate();
    if (Object.keys(errs).length) {
      setErrors(errs);
      focusFirstError(errs);
      return;
    }

    setErrors({});
    setServerError(null);
    setPhase("saving");

    const payload = {
      type: form.type || "SHIPPING",
      fullName: form.fullName.trim(),
      phone: form.phone.replace(/\D/g, "").slice(-10),
      line1: form.line1.trim(),
      ...(form.line2?.trim() ? { line2: form.line2.trim() } : {}),
      city: form.city.trim(),
      state: form.state.trim(),
      postalCode: form.postalCode.trim(),
      country: form.country || "IN",
      isDefault: Boolean(form.isDefault),
    };

    try {
      const response = await addressApi.create(payload);
      setPhase("saved");
      toast.success("Address saved");
      savedTimer.current = setTimeout(() => {
        onSuccess?.(response.data);
        onClose();
      }, 550);
    } catch (err) {
      console.error("Failed to add address:", err);
      const message =
        err?.message ||
        err?.response?.data?.message ||
        "We couldn’t save this address. Check the details and try again.";
      setServerError(message);
      setPhase("idle");
      if (Array.isArray(err?.fieldErrors)) {
        const fieldMap = {};
        err.fieldErrors.forEach(({ field, message: m }) => {
          fieldMap[field] = m;
        });
        setErrors((prev) => ({ ...prev, ...fieldMap }));
        focusFirstError(fieldMap);
      }
    }
  };

  // Keep a prefilled state that isn't in our list selectable.
  const stateOptions =
    form.state && !INDIAN_STATES.includes(form.state) ? [form.state, ...INDIAN_STATES] : INDIAN_STATES;

  const aria = (name) => ({
    "aria-invalid": errors[name] ? "true" : "false",
    ...(errors[name] ? { "aria-describedby": `addr-${name}-error` } : {}),
  });

  return createPortal(
    <div className="fixed inset-0 z-[9999]">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-neutral-950/45 backdrop-blur-xs dark:bg-black/65"
        onClick={() => {
          if (!busy) onClose();
        }}
        aria-hidden="true"
      />

      <div className="pointer-events-none fixed inset-0 flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-address-title"
          className="pointer-events-auto flex max-h-[calc(100dvh-32px)] w-full max-w-[640px] flex-col overflow-hidden rounded-3xl bg-white text-left text-[#111111] shadow-2xl dark:bg-neutral-900 dark:text-white dark:ring-1 dark:ring-white/10"
          style={{ fontFamily: "'Poppins', system-ui, sans-serif" }}
        >
          {/* Header */}
          <div className="flex flex-none items-start gap-4 border-b border-[#EFEDE8] px-6 pt-6 pb-5 dark:border-neutral-800">
            <div className="min-w-0 flex-1">
              <h2 id="add-address-title" className="m-0 text-[22px] leading-7 font-semibold">
                Add a shipping address
              </h2>
              <p className="mt-1 text-sm leading-5 text-[#585653] dark:text-neutral-400">
                We’ll deliver your orders here. All fields are needed unless marked optional.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              aria-label="Close"
              className="grid h-11 w-11 flex-none cursor-pointer place-items-center rounded-full border-0 bg-[#F1EFEA] text-[#111111] transition-colors hover:bg-[#E6E4DF] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-neutral-800 dark:text-white dark:hover:bg-neutral-700"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>

          {/* Body */}
          <form
            id="add-address-form"
            ref={formRef}
            noValidate
            onSubmit={handleSubmit}
            className="min-h-0 flex-1 overflow-y-auto p-6"
          >
            {serverError ? (
              <div
                role="alert"
                className="mb-5 rounded-[14px] border border-[#C01323]/25 bg-[#FDF2F3] px-4 py-3 text-sm leading-5 text-[#C01323] dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-300"
              >
                {serverError}
              </div>
            ) : null}

            <fieldset disabled={busy} className="group m-0 min-w-0 border-0 p-0">
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] items-start gap-x-4 gap-y-5">
                <Field id="addr-fullName" label="Full name" error={errors.fullName}>
                  <input
                    id="addr-fullName"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    autoCapitalize="words"
                    placeholder="Who should we deliver to?"
                    value={form.fullName}
                    onChange={handleChange}
                    className={inputCls}
                    {...aria("fullName")}
                  />
                </Field>

                <Field id="addr-phone" label="Mobile number" error={errors.phone}>
                  <span className="text-base text-[#585653] dark:text-neutral-400">+91</span>
                  <input
                    id="addr-phone"
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    maxLength={10}
                    placeholder="10-digit mobile number"
                    value={form.phone}
                    onChange={handleChange}
                    className={inputCls}
                    {...aria("phone")}
                  />
                </Field>

                <Field id="addr-line1" label="House no., street and area" error={errors.line1}>
                  <input
                    id="addr-line1"
                    name="line1"
                    type="text"
                    autoComplete="address-line1"
                    placeholder="e.g. Plot no. 27, GDA Colony, Gokul Nagar"
                    value={form.line1}
                    onChange={handleChange}
                    className={inputCls}
                    {...aria("line1")}
                  />
                </Field>

                <Field id="addr-line2" label="Landmark" optional error={errors.line2}>
                  <input
                    id="addr-line2"
                    name="line2"
                    type="text"
                    autoComplete="address-line2"
                    placeholder="e.g. Near Lal Hanuman Temple"
                    value={form.line2}
                    onChange={handleChange}
                    className={inputCls}
                    {...aria("line2")}
                  />
                </Field>

                <Field id="addr-postalCode" label="PIN code" error={errors.postalCode}>
                  <input
                    id="addr-postalCode"
                    name="postalCode"
                    type="text"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={6}
                    placeholder="6 digits"
                    value={form.postalCode}
                    onChange={handleChange}
                    className={inputCls}
                    {...aria("postalCode")}
                  />
                </Field>

                <Field id="addr-city" label="City" error={errors.city}>
                  <input
                    id="addr-city"
                    name="city"
                    type="text"
                    autoComplete="address-level2"
                    placeholder="e.g. Kalaburagi"
                    value={form.city}
                    onChange={handleChange}
                    className={inputCls}
                    {...aria("city")}
                  />
                </Field>

                <Field id="addr-state" label="State" error={errors.state}>
                  <select
                    id="addr-state"
                    name="state"
                    autoComplete="address-level1"
                    value={form.state}
                    onChange={handleChange}
                    className={selectCls}
                    {...aria("state")}
                  >
                    <option value="">Choose a state</option>
                    {stateOptions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  {CHEVRON}
                </Field>

                <Field id="addr-country" label="Country">
                  <select
                    id="addr-country"
                    name="country"
                    autoComplete="country"
                    value={form.country}
                    onChange={handleChange}
                    className={selectCls}
                  >
                    <option value="IN">India</option>
                  </select>
                  {CHEVRON}
                </Field>
              </div>
            </fieldset>
          </form>

          {/* Footer */}
          <div className="flex flex-none flex-wrap items-center gap-3 border-t border-[#EFEDE8] bg-white px-6 py-4 dark:border-neutral-800 dark:bg-neutral-900">
            <label className="flex min-h-11 flex-[1_1_200px] cursor-pointer items-center gap-2.5 text-sm text-[#111111] select-none dark:text-white">
              <input
                type="checkbox"
                name="isDefault"
                form="add-address-form"
                checked={form.isDefault}
                onChange={handleChange}
                disabled={busy}
                className="m-0 h-5 w-5 cursor-pointer accent-[#111111] dark:accent-white"
              />
              Make this my default address
            </label>
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="h-[52px] cursor-pointer rounded-[14px] border border-[#E6E4DF] bg-white px-6 text-[15px] font-semibold tracking-[0.1px] text-[#111111] transition-colors hover:bg-[#F7F6F3] disabled:cursor-not-allowed disabled:opacity-60 dark:border-neutral-700 dark:bg-transparent dark:text-white dark:hover:bg-neutral-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-address-form"
              aria-busy={phase === "saving"}
              disabled={busy}
              className={[
                "flex h-[52px] min-w-[172px] cursor-pointer items-center justify-center gap-2.5 rounded-[14px] border-0 px-6 text-[15px] font-semibold tracking-[0.1px] text-white transition-colors disabled:cursor-default dark:text-neutral-900",
                phase === "saving"
                  ? "bg-[#2C2B29] dark:bg-neutral-200"
                  : "bg-[#111111] hover:bg-[#2C2B29] dark:bg-white dark:hover:bg-neutral-200",
              ].join(" ")}
            >
              {phase === "saving" ? SPINNER : null}
              {phase === "saved" ? CHECK : null}
              {phase === "saving" ? "Saving…" : phase === "saved" ? "Saved" : "Save address"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
