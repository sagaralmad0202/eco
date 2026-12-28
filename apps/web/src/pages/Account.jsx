import { useEffect, useState, useRef, useCallback, useId } from "react";
import { deliveryMessage } from "../utils/delivery";
import toast from "react-hot-toast";
import { Link, useNavigate, useLocation } from "react-router-dom";
import Header from "../components/layout/Header";
import Footer from "../components/layout/Footer";
import defaultAvatar from "../assets/avatar1.webp";
import { useApiRequest } from "../hooks/useApiRequest";
import { useAsyncAction } from "../hooks/useAsyncAction";
import { useCart } from "../hooks/useCart";
import Thumb from "../components/common/Thumb";
import PriceTag from "../components/product/PriceTag";
import ProductCard from "../components/product/ProductCard";
import QuickViewPanel from "../components/product/QuickViewPanel";
import { useAppSelector, useAppDispatch } from "../redux/hooks";
import {
  selectWishlistItems,
  selectWishlistStatus,
  fetchWishlist,
} from "../redux/slices/wishlistSlice";
import WishlistSkeleton from "../components/skeletons/WishlistSkeleton";
import { OrdersSkeleton } from "../components/skeletons/AccountSkeletons";
import { updateProfile as updateAuthProfile } from "../redux/slices/authSlice";
import orderApi from "../services/orderApi";
import productsApi from "../services/productsApi";
import accountApi from "../services/accountApi";
import addressApi from "../services/addressApi";
import authApi from "../services/authApi";
import { fieldErrorMap } from "../services/http/errors";
import { notifyError } from "../services/http/notify";
import AddAddressModal from "../components/account/AddAddressModal";
import RailNotice from "../components/common/RailNotice";
import NotificationCenter from "../components/notifications/NotificationCenter";
import NotificationPreferences from "../components/notifications/NotificationPreferences";

const tabs = [
  "Settings",
  "Wishlists",
  "Orders history",
  "Change password",
  "Billing",
  "Notifications",
];

const tabRoutes = {
  Settings: "/account",
  Wishlists: "/account-wishlists",
  "Orders history": "/orders",
  "Change password": "/account-password",
  Billing: "/account-billing",
  Notifications: "/account-notifications",
};

const fieldTextStyle = {
  fontFamily: '"Poppins", "Poppins Fallback", sans-serif',
  fontSize: "16px",
  fontWeight: 400,
  lineHeight: "24px",
  letterSpacing: "0px",
};

const genderOptions = ["Male", "Female", "Other"];

const orderDateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "long",
  year: "numeric",
});

const formatOrderDate = (value) =>
  value ? orderDateFormatter.format(new Date(value)) : "Date unavailable";

const formatOrderStatus = (status) => {
  const normalized = String(status ?? "Order").toLowerCase();
  return `${normalized.charAt(0).toUpperCase()}${normalized.slice(1)}`;
};

function CameraIcon({ size = 30 }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      color="currentColor"
      stroke="currentColor"
      aria-hidden="true"
    >
      <path
        d="M3 16L7.46967 11.5303C7.80923 11.1908 8.26978 11 8.75 11C9.23022 11 9.69077 11.1908 10.0303 11.5303L14 15.5M15.5 17L14 15.5M14 15.5L15.521 13.979C16.3523 13.1477 17.7007 13.1477 18.532 13.979L21 16.447"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
      <path
        d="M12 2.5C7.77027 2.5 5.6554 2.5 4.25276 3.69797C4.05358 3.86808 3.86808 4.05358 3.69797 4.25276C2.5 5.6554 2.5 7.77027 2.5 12C2.5 16.2297 2.5 18.3446 3.69797 19.7472C3.86808 19.9464 4.05358 20.1319 4.25276 20.302C5.6554 21.5 7.77027 21.5 12 21.5C16.2297 21.5 18.3446 21.5 19.7472 20.302C19.9464 20.1319 20.1319 19.9464 20.302 19.7472C21.5 18.3446 21.5 16.2297 21.5 12"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.5"
      />
      <path
        d="M21.5 6H18M18 6H14.5M18 6V2.5M18 6V9.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
    </svg>
  );
}

function FieldIcon({ type }) {
  if (type === "mail") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        color="currentColor"
        data-slot="icon"
        aria-hidden="true"
      >
        <path
          d="M2 6L8.91302 9.91697C11.4616 11.361 12.5384 11.361 15.087 9.91697L22 6"
          stroke="currentColor"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
        <path
          d="M2.01577 13.4756C2.08114 16.5412 2.11383 18.0739 3.24496 19.2094C4.37608 20.3448 5.95033 20.3843 9.09883 20.4634C11.0393 20.5122 12.9607 20.5122 14.9012 20.4634C18.0497 20.3843 19.6239 20.3448 20.7551 19.2094C21.8862 18.0739 21.9189 16.5412 21.9842 13.4756C22.0053 12.4899 22.0053 11.5101 21.9842 10.5244C21.9189 7.45886 21.8862 5.92609 20.7551 4.79066C19.6239 3.65523 18.0497 3.61568 14.9012 3.53657C12.9607 3.48781 11.0393 3.48781 9.09882 3.53656C5.95033 3.61566 4.37608 3.65521 3.24495 4.79065C2.11382 5.92608 2.08114 7.45885 2.01577 10.5244C1.99474 11.5101 1.99475 12.4899 2.01577 13.4756Z"
          stroke="currentColor"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
      </svg>
    );
  }

  if (type === "calendar") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        color="currentColor"
        data-slot="icon"
        aria-hidden="true"
      >
        <path
          d="M16 2V6M8 2V6"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
        <path
          d="M13 4H11C7.22876 4 5.34315 4 4.17157 5.17157C3 6.34315 3 8.22876 3 12V14C3 17.7712 3 19.6569 4.17157 20.8284C5.34315 22 7.22876 22 11 22H13C16.7712 22 18.6569 22 19.8284 20.8284C21 19.6569 21 17.7712 21 14V12C21 8.22876 21 6.34315 19.8284 5.17157C18.6569 4 16.7712 4 13 4Z"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
        <path
          d="M3 10H21"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
        <path
          d="M10 18.5002L9.99999 13.8474C9.99999 13.6557 9.86325 13.5002 9.69458 13.5002H9M14 18.4983L15.4855 13.8923C15.4951 13.8626 15.5 13.8315 15.5 13.8002C15.5 13.6346 15.3657 13.5002 15.2 13.5002L13 13.5"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
      </svg>
    );
  }

  if (type === "location") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        color="currentColor"
        data-slot="icon"
        aria-hidden="true"
      >
        <path
          d="M22 10V9.21749C22 7.27787 22 6.30807 21.4142 5.7055C20.8284 5.10294 19.8856 5.10294 18 5.10294H15.9214C15.004 5.10294 14.9964 5.10116 14.1715 4.68834L10.8399 3.02114C9.44884 2.32504 8.75332 1.97699 8.01238 2.00118C7.27143 2.02537 6.59877 2.41808 5.25345 3.20351L4.02558 3.92037C3.03739 4.49729 2.54329 4.78576 2.27164 5.26564C2 5.74553 2 6.32993 2 7.49873V15.7157C2 17.2514 2 18.0193 2.34226 18.4467C2.57001 18.731 2.88916 18.9222 3.24226 18.9856C3.77226 19.0808 4.42148 18.7018 5.71987 17.9437C6.60156 17.429 7.45011 16.8944 8.50487 17.0394C9.38869 17.1608 10.21 17.7185 11 18.1138"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
        <path
          d="M8 2L8 17"
          stroke="currentColor"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
        <path
          d="M15 5V9.5"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
        <path
          d="M18.3083 21.6835C18.0915 21.8865 17.8017 22 17.5001 22C17.1985 22 16.9087 21.8865 16.6919 21.6835C14.7063 19.813 12.0455 17.7235 13.3431 14.6898C14.0447 13.0496 15.7289 12 17.5001 12C19.2713 12 20.9555 13.0496 21.6571 14.6898C22.9531 17.7196 20.2988 19.8194 18.3083 21.6835Z"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <path
          d="M17.5 16.5H17.509"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
        />
      </svg>
    );
  }

  if (type === "phone") {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        color="currentColor"
        data-slot="icon"
        aria-hidden="true"
      >
        <path
          d="M12 19H12.01"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
        />
        <path
          d="M13.5 2H10.5C8.14298 2 6.96447 2 6.23223 2.73223C5.5 3.46447 5.5 4.64298 5.5 7V17C5.5 19.357 5.5 20.5355 6.23223 21.2678C6.96447 22 8.14298 22 10.5 22H13.5C15.857 22 17.0355 22 17.7678 21.2678C18.5 20.5355 18.5 19.357 18.5 17V7C18.5 4.64298 18.5 3.46447 17.7678 2.73223C17.0355 2 15.857 2 13.5 2Z"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
      </svg>
    );
  }

  return null;
}

/** Error text under a field: icon + words, linked to the field (DESIGN.md 7.1, 7.4). */
function FieldError({ id, children }) {
  return (
    <p id={id} className="mt-1 flex items-start gap-1.5 text-xs/[17px] text-danger">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="mt-px shrink-0">
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
        <path d="M12 7.5v5.5M12 16.5h.01" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <span>{children}</span>
    </p>
  );
}

/** Field outline shared by inputs, the select and the textarea: border.control at rest,
 *  ink on focus (2 px in total, no layout shift), danger on error. */
const fieldFrame = (error) =>
  `border transition-[border-color,box-shadow] duration-150 ease-standard focus-within:border-focus focus-within:ring-1 focus-within:ring-focus ${
    error ? "border-danger ring-1 ring-danger" : "border-line-control"
  }`;

function TextInput({ label, icon, hint, error, fieldClassName = "", style, readOnly, ...props }) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;

  return (
    <div className={`text-left ${fieldClassName}`}>
      <label htmlFor={id} className="block text-sm/5 font-medium text-fg select-none">
        {label}
      </label>
      <div
        className={`relative mt-2 flex h-[52px] items-center rounded-input ${fieldFrame(error)} ${
          readOnly ? "bg-surface-muted" : "bg-white dark:bg-white/5"
        }`}
      >
        {icon ? (
          <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-fg-tertiary">
            {icon}
          </span>
        ) : null}
        <input
          id={id}
          readOnly={readOnly}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`h-full w-full min-w-0 appearance-none rounded-input border-0 bg-transparent pr-4 outline-none placeholder:text-fg-tertiary focus:ring-0 ${
            icon ? "pl-11" : "pl-4"
          } ${readOnly ? "cursor-default text-fg-secondary" : "text-fg"}`}
          style={{ ...fieldTextStyle, ...style }}
          {...props}
        />
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 text-xs/[17px] text-fg-tertiary">
          {hint}
        </p>
      ) : null}
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </div>
  );
}


const EMPTY_PASSWORDS = { current: "", next: "", confirm: "" };

/** The backend's own rules (validators/auth.validators.js), checked before asking it. */
function passwordProblems({ current, next, confirm }) {
  const strong = next.length >= 8 && /[a-zA-Z]/.test(next) && /[0-9]/.test(next);
  return Object.fromEntries(
    Object.entries({
      current: current ? null : "Enter your current password.",
      next: !strong
        ? "Use at least 8 characters with a letter and a number."
        : next === current
          ? "Choose a password different from your current one."
          : null,
      confirm: confirm === next ? null : "Those passwords do not match.",
    }).filter(([, problem]) => problem),
  );
}

function ChangePasswordPanel() {
  const formRef = useRef(null);
  const [form, setForm] = useState(EMPTY_PASSWORDS);
  const [errors, setErrors] = useState({});
  const { run: changePassword, pending } = useAsyncAction(authApi.changePassword);

  const show = (problems) => {
    setErrors(problems);
    const first = Object.keys(EMPTY_PASSWORDS).find((name) => problems[name]);
    if (first) formRef.current?.elements[first]?.focus();
    return Boolean(first);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (show(passwordProblems(form))) return;
    const { ok, error } = await changePassword({ currentPassword: form.current, newPassword: form.next });
    if (ok) {
      setForm(EMPTY_PASSWORDS);
      toast.success("Password changed. Your other devices are signed out.");
      return;
    }
    const fields = fieldErrorMap(error);
    if (error.status === 401) show({ current: "Your current password is incorrect." });
    else if (fields.currentPassword || fields.newPassword) show({ current: fields.currentPassword, next: fields.newPassword });
    else notifyError(error);
  };

  const field = (name, label, autoComplete, hint) => (
    <TextInput
      label={label}
      type="password"
      name={name}
      autoComplete={autoComplete}
      hint={hint}
      value={form[name]}
      error={errors[name]}
      disabled={pending}
      onChange={(event) => {
        const { value } = event.target;
        setForm((now) => ({ ...now, [name]: value }));
        setErrors((now) => ({ ...now, [name]: undefined }));
      }}
    />
  );

  return (
    <div className="flex flex-col gap-y-10 text-left sm:gap-y-12">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900 dark:text-neutral-100">
          Update your password
        </h1>
        <p className="mt-4 text-neutral-500 dark:text-neutral-400">
          Update your password to keep your account secure.
        </p>
      </div>

      <form ref={formRef} onSubmit={handleSubmit} noValidate className="w-full max-w-xl space-y-8">
        {field("current", "Current password", "current-password")}
        {field("next", "New password", "new-password", "At least 8 characters with a letter and a number.")}
        {field("confirm", "Confirm password", "new-password")}

        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className="relative isolate inline-flex h-[46px] items-center justify-center gap-x-2 rounded-full border border-transparent bg-neutral-900 px-[23px] text-sm/6 font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 cursor-pointer disabled:cursor-wait disabled:opacity-70"
        >
          <span
            className="absolute left-1/2 top-1/2 size-[max(100%,2.75rem)] -translate-x-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          {pending ? "Updating…" : "Update password"}
        </button>
        <p className="text-sm text-neutral-500 dark:text-neutral-400">
          Don’t know it, or joined with Google?{" "}
          <Link to="/forgot-password" className="font-medium text-fg underline underline-offset-4">
            Email me a link
          </Link>
        </p>
      </form>
    </div>
  );
}

const loadAddresses = async () => (await addressApi.list()).data ?? [];

function BillingPanel() {
  const { data: addresses, loading, error, retry, mutate } = useApiRequest("addresses", loadAddresses);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // The server knows best (it may have picked another default address). When it
  // can't be reached, what is on screen stays.
  const refresh = () => loadAddresses().then(mutate, () => {});

  // Gone at once; back in its place if the server refuses.
  const handleDelete = async (address) => {
    const place = addresses.indexOf(address);
    mutate((list) => list.filter(({ id }) => id !== address.id));
    try {
      await addressApi.remove(address.id);
      toast.success("Address deleted successfully");
      refresh();
    } catch (err) {
      mutate((list) => list.toSpliced(place, 0, address));
      toast.error(err.message || "Failed to delete address");
    }
  };

  const handleAdded = (address) => {
    mutate((list) => [address, ...(list ?? []).filter(({ id }) => id !== address.id)]);
    refresh();
  };

  return (
    <div className="text-left space-y-10">
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-neutral-900 dark:text-neutral-100">
              Shipping & Billing Addresses
            </h1>
            <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
              Manage your saved delivery addresses for faster checkout.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-neutral-900 dark:bg-white px-6 py-2.5 text-sm font-medium text-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-100 transition-colors shadow-sm cursor-pointer shrink-0"
          >
            <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
              <path d="M10.75 4.75a.75.75 0 00-1.5 0v4.5h-4.5a.75.75 0 000 1.5h4.5v4.5a.75.75 0 001.5 0v-4.5h4.5a.75.75 0 000-1.5h-4.5v-4.5z" />
            </svg>
            Add New Address
          </button>
        </div>

        {/* Address Cards */}
        <div className="mt-8">
          {loading ? (
            <div role="status" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <span className="sr-only">Loading your addresses</span>
              <div className="h-[193px] rounded-2xl bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
              <div className="hidden h-[193px] rounded-2xl bg-neutral-100 sm:block dark:bg-neutral-800 animate-pulse" />
            </div>
          ) : error ? (
            <RailNotice status="failed" error={error.userMessage} onRetry={retry} />
          ) : addresses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 p-8 text-center">
              <p className="text-neutral-500 dark:text-neutral-400 text-sm">
                No shipping addresses saved yet.
              </p>
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-neutral-900 dark:bg-white px-5 py-2 text-xs sm:text-sm font-medium text-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-100 transition-colors cursor-pointer"
              >
                + Add Your First Address
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="relative rounded-2xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-5 shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-semibold text-neutral-900 dark:text-white">
                        {addr.fullName}
                      </h3>
                      {addr.isDefault && (
                        <span className="rounded-full bg-neutral-100 dark:bg-neutral-800 px-2.5 py-0.5 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
                      {addr.line1}
                      {addr.line2 ? `, ${addr.line2}` : ""}
                    </p>
                    <p className="text-sm text-neutral-600 dark:text-neutral-400">
                      {addr.city}, {addr.state} - {addr.postalCode}
                    </p>
                    <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400 font-medium">
                      Phone: {addr.phone}
                    </p>
                  </div>

                  <div className="mt-5 pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => handleDelete(addr)}
                      aria-label={`Delete the address of ${addr.fullName}, ${addr.line1}`}
                      className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <AddAddressModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleAdded}
      />
    </div>
  );
}

function GenderDropdown({ value, onChange, error }) {
  const id = useId();
  return (
    <div className="text-left">
      <label htmlFor={id} className="block text-sm/5 font-medium text-fg select-none">
        Gender
      </label>
      <div className={`relative mt-2 rounded-input bg-white dark:bg-white/5 ${fieldFrame(error)}`}>
        <select
          id={id}
          name="gender"
          value={value || ""}
          onChange={onChange}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`block h-[50px] w-full cursor-pointer appearance-none rounded-input border-0 bg-transparent pr-11 pl-4 text-left outline-none focus:ring-0 ${
            value ? "text-fg" : "text-fg-tertiary"
          }`}
          style={fieldTextStyle}
        >
          <option value="" className="text-neutral-500 dark:bg-neutral-900 dark:text-neutral-400">
            Select gender
          </option>
          {genderOptions.map((option) => (
            <option key={option} value={option} className="text-neutral-900 dark:bg-neutral-900 dark:text-white">
              {option}
            </option>
          ))}
        </select>
        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-4 text-fg-tertiary">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
            <path d="M4.5 6.25L8 9.75L11.5 6.25" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
          </svg>
        </div>
      </div>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </div>
  );
}

const loadOrders = (page) => orderApi.history({ page, limit: 10 });

function OrdersHistoryPanel() {
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const { data, loading, error, retry, mutate } = useApiRequest("orders", () => loadOrders(1));
  const orders = data?.items;
  const { run: loadOlder, pending: loadingOlder } = useAsyncAction(loadOrders);
  const showOlder = async () => {
    const { ok, data: older, error: problem } = await loadOlder(data.pagination.page + 1);
    if (problem) notifyError(problem);
    if (!ok) return;
    // An order placed meanwhile moves the pages by one: never show one twice.
    const known = new Set(orders.map(({ id }) => id));
    mutate({ ...older, items: [...orders, ...older.items.filter(({ id }) => !known.has(id))] });
  };
  const [buyingOrderId, setBuyingOrderId] = useState(null);

  const handleBuyAgain = async (order) => {
    if (buyingOrderId) return;
    const buyableItems = order.items.filter((item) => item.variantId);

    if (buyableItems.length === 0) {
      toast.error("These products are no longer available.");
      return;
    }

    setBuyingOrderId(order.id);
    try {
      for (const item of buyableItems) {
        const result = await addToCart(
          { variantId: item.variantId },
          item.quantity,
        );
        if (!result.ok) throw new Error(result.error);
      }
      toast.success("Order items added to your cart.");
    } catch (error) {
      toast.error(error.message ?? "Could not add this order to your cart.");
    } finally {
      setBuyingOrderId(null);
    }
  };

  const handleLeaveReview = async (item) => {
    try {
      let productId = item.productId;

      if (!productId && item.productSlug) {
        const response = await productsApi.getBySlug(item.productSlug);
        productId = response?.data?.id;
      }

      if (!productId) {
        throw new Error("This product is no longer available.");
      }

      navigate(`/products/${productId}`);
    } catch (error) {
      toast.error(error.message ?? "Could not open this product.");
    }
  };

  return (
    <div className="flex flex-col gap-y-10 text-left sm:gap-y-12">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900 dark:text-neutral-100">
          Order history
        </h1>
        <p className="mt-4 text-neutral-500 dark:text-neutral-400">
          Check the status of recent orders, manage returns, and discover
          similar products.
        </p>
      </div>

      <div className="space-y-10 sm:space-y-12">
        {loading ? <OrdersSkeleton /> : null}

        {error ? (
          <RailNotice status="failed" error={error.userMessage} onRetry={retry} />
        ) : null}

        {orders?.length === 0 ? (
          <EmptyState
            icon="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007Z"
            title="No orders yet"
            body="When you buy something, you can follow it here."
            action="Go to the shop"
          />
        ) : null}

        {orders?.map((order) => (
          <div
            key={order.id}
            className="z-0 overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
          >
            {/* Order Header */}
            <div className="flex flex-col bg-neutral-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-8 dark:bg-neutral-800/5">
              <div>
                <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                  #{order.orderNumber}
                </h3>
                <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
                  {formatOrderStatus(order.status)} on{" "}
                  {formatOrderDate(order.placedAt)}
                </p>
                {order.delivery ? (
                  <p className="text-sm text-neutral-700 dark:text-neutral-300 mt-1">
                    {deliveryMessage(order.delivery)}
                  </p>
                ) : null}
              </div>
              <div className="mt-3 flex gap-x-1.5 sm:mt-0">
                <button
                  type="button"
                  onClick={() => handleBuyAgain(order)}
                  disabled={buyingOrderId === order.id}
                  className="relative isolate inline-flex items-center justify-center gap-x-2 rounded-full border text-base/6 sm:text-sm/6 font-medium bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-neutral-200 px-[15px] py-[9px] sm:px-[23px] hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors shadow-sm cursor-pointer"
                >
                  Buy again
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/orders/${order.id}`)}
                  className="relative isolate inline-flex items-center justify-center gap-x-2 rounded-full border text-base/6 sm:text-sm/6 font-medium bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-neutral-200 px-[15px] py-[9px] sm:px-[23px] hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors shadow-sm cursor-pointer"
                >
                  View order
                </button>
              </div>
            </div>

            {/* Order Items */}
            <div className="divide-y divide-neutral-200 dark:divide-neutral-700 border-t border-neutral-200 dark:border-neutral-700 p-2 sm:p-8">
              {order.items.map((item) => (
                <div
                  key={item.id}
                  className="flex py-4 first:pt-0 last:pb-0 sm:py-7"
                >
                  {/* Product thumbnail */}
                  <div className="relative h-24 w-16 sm:w-20 shrink-0 overflow-hidden rounded-xl bg-neutral-100 dark:bg-neutral-800">
                    <Thumb src={item.imageUrl} alt={item.productName} />
                  </div>

                  {/* Product details */}
                  <div className="ml-4 flex flex-1 flex-col">
                    <div>
                      <div className="flex justify-between">
                        <div>
                          <h3 className="line-clamp-1 text-base font-medium text-neutral-900 dark:text-neutral-100">
                            {item.productName}
                          </h3>
                          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                            {item.variantTitle}
                          </p>
                        </div>
                        <PriceTag size="sm" align="end" className="mt-0.5 shrink-0" price={item.lineTotal} />
                      </div>
                    </div>

                    <div className="flex flex-1 items-end justify-between text-sm">
                      <p className="text-neutral-500 dark:text-neutral-400">
                        Qty {item.quantity}
                      </p>
                      <div className="flex">
                        <button
                          type="button"
                          onClick={() => handleLeaveReview(item)}
                          className="cursor-pointer border-0 bg-transparent p-0 font-medium no-underline transition-all"
                          style={{ color: "#0284C7" }}
                        >
                          Leave review
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}

        {data?.pagination?.hasNext && (
          <div className="text-center">
            <button
              type="button"
              onClick={showOlder}
              disabled={loadingOlder}
              aria-busy={loadingOlder || undefined}
              className="h-11 cursor-pointer rounded-full border border-line-control px-6 text-sm font-medium text-fg transition-colors hover:bg-surface-muted disabled:cursor-wait disabled:opacity-60"
            >
              {loadingOlder ? "Loading…" : "Show older orders"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyState({ icon, title, body, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-400">
        <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
        </svg>
      </div>
      <h3 className="mt-4 text-lg font-medium text-neutral-900 dark:text-neutral-100">{title}</h3>
      <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{body}</p>
      <Link
        to="/shop"
        className="mt-6 inline-flex h-11 items-center justify-center rounded-full bg-neutral-900 px-6 text-sm font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
      >
        {action}
      </Link>
    </div>
  );
}

function WishlistPanel() {
  const dispatch = useAppDispatch();
  const products = useAppSelector(selectWishlistItems);
  const status = useAppSelector(selectWishlistStatus);
  const [quickView, setQuickView] = useState({ product: null, open: false });
  const closeQuickView = useCallback(() => setQuickView((now) => ({ ...now, open: false })), []);

  useEffect(() => {
    if (status === "idle") dispatch(fetchWishlist());
  }, [dispatch, status]);

  return (
    <div className="flex flex-col gap-y-10 text-left sm:gap-y-12">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900 dark:text-neutral-100">
          Wishlists
        </h1>
        <p className="mt-4 text-neutral-500 dark:text-neutral-400">
          Check out your wishlists. You can add or remove items from your
          wishlists.
        </p>
      </div>

      {products.length > 0 ? (
        <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 md:gap-x-8 lg:grid-cols-3">
          {products.map((product, index) => (
            <ProductCard
              key={product.id}
              data={product}
              gridMode
              imagePriority={index === 0}
              onQuickView={() => setQuickView({ product, open: true })}
            />
          ))}
        </div>
      ) : status === "failed" ? (
        <RailNotice
          status="failed"
          error="We’re having trouble loading this content."
          onRetry={() => dispatch(fetchWishlist())}
        />
      ) : status !== "succeeded" ? (
        <WishlistSkeleton count={3} />
      ) : (
        <EmptyState
          icon="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
          title="Your wishlist is empty"
          body="Explore products and tap the heart icon to save items here."
          action="Explore products"
        />
      )}

      <QuickViewPanel isOpen={quickView.open} onClose={closeQuickView} product={quickView.product} />
    </div>
  );
}

// Initial empty form so the first render always has a value for every field.
const EMPTY_FORM = {
  fullName: "",
  email: "",
  phone: "",
  dateOfBirth: "",
  address: "",
  gender: "",
  aboutYou: "",
};

function SettingsPanel({ profile, setProfile }) {
  const dispatch = useAppDispatch();
  const fileInputRef = useRef(null);

  // Controlled form state, seeded from the fetched profile.
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  // Seed form from profile once it arrives (or changes after a save).
  useEffect(() => {
    if (!profile) return;
    setForm({
      fullName: profile.fullName ?? "",
      email: profile.email ?? "",
      phone: profile.phone ?? "",
      dateOfBirth: profile.dateOfBirth ?? "",
      address: profile.address ?? "",
      gender: profile.gender ?? "",
      aboutYou: profile.aboutYou ?? "",
    });
  }, [profile]);

  const handleChange = useCallback((e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    // Clear any field-level error as the user edits.
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;

    // Build only the fields that actually changed compared to what the server
    // last returned.  This avoids sending email (read-only) and prevents a
    // no-op round-trip when nothing changed.
    const changes = {};
    if (form.fullName !== (profile?.fullName ?? "")) changes.fullName = form.fullName;
    if (form.phone !== (profile?.phone ?? "")) changes.phone = form.phone || null;
    if (form.dateOfBirth !== (profile?.dateOfBirth ?? "")) changes.dateOfBirth = form.dateOfBirth || null;
    if (form.address !== (profile?.address ?? "")) changes.address = form.address || null;
    if (form.gender !== (profile?.gender ?? "")) changes.gender = form.gender || null;
    if (form.aboutYou !== (profile?.aboutYou ?? "")) changes.aboutYou = form.aboutYou || null;

    if (Object.keys(changes).length === 0) {
      toast("No changes to save.");
      return;
    }

    setSaving(true);
    setFieldErrors({});

    try {
      const response = await accountApi.updateProfile(changes);
      const updatedUser = response.data?.user;
      if (updatedUser) {
        setProfile(updatedUser);
        // Keep the Redux auth slice in sync so the header shows the new name, address, and avatar.
        dispatch(updateAuthProfile(updatedUser));
      }
      toast.success("Profile updated successfully");
    } catch (err) {
      if (err.fieldErrors) {
        const mapped = {};
        err.fieldErrors.forEach(({ field, message }) => { mapped[field] = message; });
        setFieldErrors(mapped);
      }
      toast.error(err.message || "Failed to update account");
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file || uploadingAvatar) return;

    // Provide immediate visual preview while uploading
    const localPreview = URL.createObjectURL(file);
    setProfile((prev) => (prev ? { ...prev, avatarUrl: localPreview } : prev));

    setUploadingAvatar(true);
    try {
      // 1. Upload the image file via the file upload API
      const response = await accountApi.uploadAvatar(file);
      const uploadedUrl =
        response.data?.publicUrl ||
        response.data?.url ||
        response.data?.user?.avatarUrl;

      if (uploadedUrl) {
        // 2. Save the returned image URL to the user account record
        const updateRes = await accountApi.updateProfile({ avatarUrl: uploadedUrl });
        const updatedUser = updateRes.data?.user || { ...profile, avatarUrl: uploadedUrl };
        setProfile(updatedUser);
        dispatch(updateAuthProfile(updatedUser));
      } else if (response.data?.user) {
        setProfile(response.data.user);
        dispatch(updateAuthProfile(response.data.user));
      }
      toast.success("Profile updated successfully");
    } catch (err) {
      toast.error(err.message || "Failed to upload image");
      // Revert preview on failure
      accountApi.getProfile().then((res) => {
        if (res.data?.user) setProfile(res.data.user);
      }).catch(() => {});
    } finally {
      setUploadingAvatar(false);
      // Reset the file input so the same file can be selected again.
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const avatarSrc = profile?.avatarUrl || defaultAvatar;

  return (
    <form className="text-left" onSubmit={handleSubmit} noValidate>
      <div>
        <h2 className="text-xl/7 font-semibold tracking-[-0.25px] text-fg">Account information</h2>
        <p className="mt-1 text-sm/5 text-fg-secondary">Keep your details up to date for faster checkout.</p>
      </div>

      <div className="mt-8 flex flex-col gap-8 md:mt-10 md:flex-row md:items-start md:gap-16">
        {/* Photo: a camera badge shows it can be changed on touch screens too;
            on hover or keyboard focus the photo dims with a "Change photo" label. */}
        <div className="flex items-center gap-4 md:flex-col md:items-start md:gap-3">
          <div className="group relative size-28 shrink-0 rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-focus md:size-32">
            <div className="size-full overflow-hidden rounded-full bg-surface-muted ring-1 ring-line">
              <img src={avatarSrc} alt={form.fullName || "Profile"} width="128" height="128" decoding="async" className="size-full object-cover" />
            </div>
            <div
              className={`absolute inset-0 flex flex-col items-center justify-center rounded-full bg-black/50 text-white transition-opacity duration-200 ease-standard ${
                uploadingAvatar ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-has-[:focus-visible]:opacity-100"
              }`}
              aria-hidden="true"
            >
              {uploadingAvatar ? (
                <>
                  <span className="size-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  <span className="mt-2 text-xs font-medium">Uploading…</span>
                </>
              ) : (
                <>
                  <CameraIcon size={24} />
                  <span className="mt-1 text-xs font-medium">Change photo</span>
                </>
              )}
            </div>
            <span
              className="pointer-events-none absolute right-0.5 bottom-0.5 grid size-9 place-items-center rounded-full bg-action text-on-action ring-4 ring-white dark:ring-neutral-950"
              aria-hidden="true"
            >
              <CameraIcon size={18} />
            </span>
            <input
              ref={fileInputRef}
              aria-label="Change profile photo"
              className="absolute inset-0 cursor-pointer rounded-full opacity-0 disabled:cursor-wait"
              type="file"
              name="avatar"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploadingAvatar}
              onChange={handleAvatarChange}
            />
          </div>
          <div>
            <p className="text-sm/5 font-medium text-fg">Profile photo</p>
            <p className="mt-0.5 text-xs/[17px] text-fg-tertiary">JPG, PNG or WebP</p>
          </div>
        </div>

        <div className="flex w-full flex-col gap-5 md:max-w-[480px]">
          <TextInput
            label="Full name"
            type="text"
            name="fullName"
            autoComplete="name"
            value={form.fullName}
            onChange={handleChange}
            error={fieldErrors.fullName}
          />
          <TextInput
            label="Email"
            type="email"
            name="email"
            value={form.email}
            readOnly
            icon={<FieldIcon type="mail" />}
            hint="Your email can’t be changed here."
          />
          <TextInput
            label="Date of birth"
            type="date"
            name="dateOfBirth"
            autoComplete="bday"
            value={form.dateOfBirth}
            onChange={handleChange}
            icon={<FieldIcon type="calendar" />}
            error={fieldErrors.dateOfBirth}
          />
          <TextInput
            label="Address"
            type="text"
            name="address"
            autoComplete="street-address"
            value={form.address}
            onChange={handleChange}
            icon={<FieldIcon type="location" />}
            error={fieldErrors.address}
          />
          <GenderDropdown value={form.gender} onChange={handleChange} error={fieldErrors.gender} />
          <TextInput
            label="Phone number"
            type="tel"
            name="phone"
            autoComplete="tel"
            value={form.phone}
            onChange={handleChange}
            icon={<FieldIcon type="phone" />}
            error={fieldErrors.phone}
          />

          <AboutField value={form.aboutYou} onChange={handleChange} error={fieldErrors.aboutYou} />

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              aria-busy={saving || undefined}
              className="inline-flex h-[52px] w-full min-w-[168px] cursor-pointer items-center justify-center rounded-full bg-action px-6 text-base font-semibold whitespace-nowrap text-on-action transition-colors duration-150 ease-standard hover:bg-action-pressed disabled:cursor-wait disabled:opacity-80 sm:w-auto"
            >
              {saving ? "Saving…" : "Update account"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

function AboutField({ value, onChange, error }) {
  const id = useId();
  return (
    <div className="text-left">
      <label htmlFor={id} className="block text-sm/5 font-medium text-fg select-none">
        About you <span className="font-normal text-fg-tertiary">(optional)</span>
      </label>
      <div className={`mt-2 rounded-input bg-white dark:bg-white/5 ${fieldFrame(error)}`}>
        <textarea
          id={id}
          rows="4"
          name="aboutYou"
          value={value}
          onChange={onChange}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="block w-full resize-y rounded-input border-0 bg-transparent px-4 py-3 text-fg outline-none placeholder:text-fg-tertiary focus:ring-0"
          style={fieldTextStyle}
        />
      </div>
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </div>
  );
}

export default function Account({ initialTab = "Settings" }) {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();

  // ----- Profile data, fetched once on mount -----
  const [profile, setProfile] = useState(null);
  const [profileStatus, setProfileStatus] = useState("loading"); // loading | succeeded | failed

  const fetchProfile = useCallback(() => {
    accountApi
      .getProfile()
      .then((response) => {
        const user = response.data?.user ?? null;
        setProfile(user);
        if (user) {
          dispatch(updateAuthProfile(user));
        }
        setProfileStatus("succeeded");
      })
      .catch((err) => {
        console.warn("Failed to load profile:", err.message);
        setProfileStatus("failed");
      });
  }, [dispatch]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const getTabFromPath = (path) => {
    if (path === "/account-wishlists" || path === "/wishlist")
      return "Wishlists";
    if (path === "/orders") return "Orders history";
    if (path === "/account-password") return "Change password";
    if (path === "/account-billing") return "Billing";
    if (path === "/account-notifications") return "Notifications";
    if (path === "/account") return "Settings";
    return initialTab;
  };

  const activeTab = getTabFromPath(location.pathname);

  // On a phone the tabs scroll sideways: bring the open one into view.
  const tabsRef = useRef(null);
  useEffect(() => {
    const show = () => {
      const box = tabsRef.current;
      const tab = box?.querySelector("[aria-current]");
      if (tab) box.scrollLeft = tab.offsetLeft - box.offsetLeft - (box.clientWidth - tab.offsetWidth) / 2;
    };
    show();
    document.fonts?.ready.then(show); // the words get wider with the shop's own font
  }, [activeTab]);

  // Header summary line — shows real data when available, falls back gracefully.
  const headerName = profile?.fullName || "";

  return (
    <div className="nc-AccountPage min-h-screen bg-white text-neutral-950 dark:bg-neutral-950 dark:text-neutral-50">
      <div className="sticky top-0 z-50 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <Header height="79.2px" />
      </div>

      <main className="container">
        <div className="mx-auto max-w-4xl pt-10 sm:pt-12 lg:pt-16">
          <section className="text-left">
            <h1 className="text-2xl/8 font-semibold tracking-[-0.35px] text-fg lg:text-[28px]/9">Account</h1>
            {profileStatus === "loading" ? (
              <span className="mt-1 block h-6 w-48 animate-pulse rounded bg-surface-muted bg-clip-content py-0.5" />
            ) : headerName || profile?.email ? (
              <p className="mt-1 text-base/6 text-fg-secondary">
                {headerName}
                {headerName && profile?.email ? <span aria-hidden="true"> · </span> : null}
                {profile?.email ? <span className="text-fg-tertiary">{profile.email}</span> : null}
              </p>
            ) : null}
          </section>

          <nav aria-label="Account sections" className="mt-8 border-b border-line">
            <div ref={tabsRef} className="hidden-scrollbar -mb-px flex gap-x-6 overflow-x-auto md:gap-x-10">
              {tabs.map((tab) => {
                const active = activeTab === tab;
                return (
                  <a
                    key={tab}
                    href={tabRoutes[tab]}
                    aria-current={active ? "page" : undefined}
                    onClick={(event) => {
                      event.preventDefault();
                      navigate(tabRoutes[tab]);
                    }}
                    className={`block shrink-0 border-b-2 py-4 text-sm/5 transition-colors duration-150 ease-standard sm:text-base/6 ${
                      active
                        ? "border-fg font-medium text-fg"
                        : "border-transparent text-fg-secondary hover:border-line-strong hover:text-fg"
                    }`}
                  >
                    {tab}
                  </a>
                );
              })}
            </div>
          </nav>
        </div>

        <div className="mx-auto max-w-4xl pt-10 pb-16 sm:pt-12 lg:pb-24">
          {activeTab === "Settings" ? (
            profileStatus === "loading" ? (
              <div aria-busy="true" aria-label="Loading account information">
                <div className="h-7 w-56 animate-pulse rounded bg-surface-muted" />
                <div className="mt-8 flex flex-col gap-8 md:mt-10 md:flex-row md:items-start md:gap-16">
                  <div className="size-28 shrink-0 animate-pulse rounded-full bg-surface-muted md:size-32" />
                  <div className="flex w-full flex-col gap-5 md:max-w-[480px]">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="space-y-2">
                        <div className="h-4 w-24 animate-pulse rounded bg-surface-muted" />
                        <div className="h-[52px] w-full animate-pulse rounded-input bg-surface-muted" />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : profileStatus === "failed" ? (
              <RailNotice
                status="failed"
                error="We’re having trouble loading this content."
                onRetry={() => {
                  setProfileStatus("loading");
                  fetchProfile();
                }}
              />
            ) : (
              <SettingsPanel profile={profile} setProfile={setProfile} />
            )
          ) : null}

          {activeTab === "Wishlists" ? <WishlistPanel /> : null}

          {activeTab === "Orders history" ? <OrdersHistoryPanel /> : null}

          {activeTab === "Change password" ? <ChangePasswordPanel /> : null}

          {activeTab === "Billing" ? <BillingPanel /> : null}

          {activeTab === "Notifications" ? (
            <>
              <NotificationCenter />
              <NotificationPreferences />
            </>
          ) : null}
        </div>
      </main>

      <Footer />
    </div>
  );
}
