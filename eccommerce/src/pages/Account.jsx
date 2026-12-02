import { useEffect, useState, useRef, useCallback } from "react";
import toast from "react-hot-toast";
import { useNavigate, useLocation } from "react-router-dom";
import Header from "../components/layout/Header";
import Footer from "../components/layout/Footer";
import defaultAvatar from "../assets/avatar1.webp";
import useWishlistToggle from "../hooks/useWishlistToggle";
import { useCart } from "../hooks/useCart";
import { formatInr } from "../utils/currency";
import { useAppSelector, useAppDispatch } from "../redux/hooks";
import {
  selectWishlistItems,
  selectWishlistStatus,
  selectWishlistPendingId,
  fetchWishlist,
} from "../redux/slices/wishlistSlice";
import WishlistSkeleton from "../components/skeletons/WishlistSkeleton";
import ProductCardSkeleton from "../components/skeletons/ProductCardSkeleton";
import { updateProfile as updateAuthProfile } from "../redux/slices/authSlice";
import orderApi from "../services/orderApi";
import productsApi from "../services/productsApi";
import accountApi from "../services/accountApi";
import addressApi from "../services/addressApi";
import AddAddressModal from "../components/AddAddressModal";
import RailNotice from "../components/RailNotice";

const tabs = [
  "Settings",
  "Wishlists",
  "Orders history",
  "Change password",
  "Billing",
];

const tabRoutes = {
  Settings: "/account",
  Wishlists: "/account-wishlists",
  "Orders history": "/orders",
  "Change password": "/account-password",
  Billing: "/account-billing",
};

const fieldTextStyle = {
  fontFamily: '"Poppins", "Poppins Fallback", sans-serif',
  fontSize: "14px",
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

const moneyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
});

const formatOrderDate = (value) =>
  value ? orderDateFormatter.format(new Date(value)) : "Date unavailable";

const formatOrderStatus = (status) => {
  const normalized = String(status ?? "Order").toLowerCase();
  return `${normalized.charAt(0).toUpperCase()}${normalized.slice(1)}`;
};

function CameraIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="30"
      height="30"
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

function TextInput({
  label,
  icon,
  fieldClassName = "",
  controlHeightClass = "h-11",
  iconLeftClass = "left-[13px]",
  iconPaddingClass = "pl-[44px]",
  inputWidthClass = "flex-1",
  inputHeightClass = "h-full",
  style,
  ...props
}) {
  return (
    <label className={`block text-left ${fieldClassName}`}>
      <span className="block text-sm/6 font-medium text-neutral-950 select-none dark:text-white">
        {label}
      </span>
      <div
        className={`relative mt-2 flex ${controlHeightClass} items-center rounded-full border border-neutral-950/10 bg-white text-neutral-500 shadow-sm transition focus-within:border-transparent focus-within:ring-2 focus-within:ring-inset focus-within:ring-[#3b82f6] dark:border-white/10 dark:bg-white/5 dark:text-neutral-400`}
      >
        {icon ? (
          <span
            className={`pointer-events-none absolute ${iconLeftClass} top-1/2 shrink-0 -translate-y-1/2`}
          >
            {icon}
          </span>
        ) : null}
        <input
          className={`${inputWidthClass} ${inputHeightClass} min-w-0 appearance-none rounded-full border-0 bg-transparent py-[9px] pr-[13px] text-base/6 text-neutral-950 outline-none placeholder:text-neutral-500 focus:ring-0 sm:text-sm/6 dark:text-white ${
            icon ? iconPaddingClass : "pl-[13px]"
          }`}
          style={{ ...fieldTextStyle, ...style }}
          {...props}
        />
      </div>
    </label>
  );
}

function PlaceholderPanel({ title, description }) {
  return (
    <div className="rounded-2xl border border-neutral-200 p-8 text-left dark:border-neutral-700">
      <h2 className="text-2xl font-semibold text-neutral-950 dark:text-neutral-50">
        {title}
      </h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-500 dark:text-neutral-400">
        {description}
      </p>
    </div>
  );
}

function ChangePasswordPanel() {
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

      <div className="w-full max-w-xl space-y-8">
        <TextInput
          label="Current password"
          type="password"
          name="current-password"
          autoComplete="current-password"
        />
        <TextInput
          label="New password"
          type="password"
          name="new-password"
          autoComplete="new-password"
        />
        <TextInput
          label="Confirm password"
          type="password"
          name="confirm-password"
          autoComplete="new-password"
        />

        <button
          type="button"
          className="relative isolate inline-flex h-[46px] items-center justify-center gap-x-2 rounded-full border border-transparent bg-neutral-900 px-[23px] text-sm/6 font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 cursor-pointer"
        >
          <span
            className="absolute left-1/2 top-1/2 size-[max(100%,2.75rem)] -translate-x-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          Update password
        </button>
      </div>
    </div>
  );
}

function BillingPanel() {
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const fetchAddresses = useCallback(async () => {
    try {
      setLoading(true);
      const res = await addressApi.list();
      setAddresses(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.warn("Failed to load addresses in account:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAddresses();
  }, [fetchAddresses]);

  const handleDelete = async (id) => {
    if (deletingId) return;
    setDeletingId(id);
    try {
      await addressApi.remove(id);
      toast.success("Address deleted successfully");
      fetchAddresses();
    } catch (err) {
      toast.error(err.message || "Failed to delete address");
    } finally {
      setDeletingId(null);
    }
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="h-36 rounded-2xl bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
              <div className="h-36 rounded-2xl bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
            </div>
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
                      onClick={() => handleDelete(addr.id)}
                      disabled={deletingId === addr.id}
                      className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer disabled:opacity-50"
                    >
                      {deletingId === addr.id ? "Deleting…" : "Delete"}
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
        onSuccess={() => fetchAddresses()}
      />
    </div>
  );
}

function GenderDropdown({ value, onChange }) {
  return (
    <label className="block text-left">
      <span className="block text-sm/6 font-medium text-neutral-950 select-none dark:text-white">
        Gender
      </span>
      <div className="relative mt-2">
        <select
          name="gender"
          value={value || ""}
          onChange={onChange}
          className="block h-11 w-full appearance-none rounded-full border border-neutral-950/10 bg-white px-4 py-2 pr-10 text-left text-neutral-950 shadow-sm outline-none transition hover:border-neutral-950/20 focus:border-transparent focus:ring-2 focus:ring-inset focus:ring-[#3b82f6] dark:border-white/10 dark:bg-neutral-900 dark:text-white cursor-pointer"
          style={fieldTextStyle}
        >
          <option value="" className="dark:bg-neutral-900 text-neutral-500 dark:text-neutral-400 py-1">
            Select gender
          </option>
          {genderOptions.map((option) => (
            <option
              key={option}
              value={option}
              className="dark:bg-neutral-900 text-neutral-900 dark:text-white py-1"
            >
              {option}
            </option>
          ))}
        </select>
        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-neutral-500">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <path
              d="M5 6.5L8 3.5L11 6.5"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.5"
            />
            <path
              d="M5 9.5L8 12.5L11 9.5"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.5"
            />
          </svg>
        </div>
      </div>
    </label>
  );
}

function StarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="h-5 w-5 pb-px text-amber-400"
    >
      <path
        fillRule="evenodd"
        d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.006 5.404.433c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.965 2.033-1.96 1.425L12 18.354l-4.626 2.825c-.996.608-2.232-.29-1.961-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.433 2.082-5.005Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      data-slot="icon"
      className="h-4 w-4"
    >
      <path
        fillRule="evenodd"
        d="M12.97 3.97a.75.75 0 0 1 1.06 0l7.5 7.5a.75.75 0 0 1 0 1.06l-7.5 7.5a.75.75 0 1 1-1.06-1.06l6.22-6.22H3a.75.75 0 0 1 0-1.5h16.19l-6.22-6.22a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function WishlistProductCard({ product }) {
  const [cartQty, setCartQty] = useState(0);
  const { isLiked, isPending, toggle } = useWishlistToggle(product);

  const handleToggle = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    void toggle();
  };

  const notifyAddToCart = () => {
    const newQty = cartQty + 1;
    setCartQty(newQty);
    const numericPrice = parseFloat(product.price) || 0;
    const totalPrice = (numericPrice * newQty).toFixed(2);
    toast.custom(
      (t) => (
        <div
          className={`${
            t.visible
              ? "animate-[slideInRight_0.3s_ease-out_forwards]"
              : "animate-[slideOutRight_0.3s_ease-in_forwards]"
          } pointer-events-auto w-full max-w-md rounded-2xl bg-white p-4 text-left text-neutral-900 shadow-lg ring-1 ring-black/5 dark:bg-neutral-800 dark:text-neutral-200 dark:ring-white/10`}
          style={{ fontFamily: '"Poppins", "Poppins Fallback", sans-serif' }}
        >
          <p className="mt-1 block text-base leading-none font-semibold">
            Added to cart!
          </p>
          <div className="mt-6 flex">
            <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-neutral-100">
              <img
                src={product.image}
                alt={product.name}
                className="h-full w-full object-contain object-center"
              />
            </div>
            <div className="ml-4 flex flex-1 flex-col">
              <div className="flex justify-between">
                <div className="text-left">
                  <h3 className="text-base font-medium">{product.name}</h3>
                  <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
                    {product.variant || product.desc}
                  </p>
                </div>
                <div className="mt-0.5">
                  <div className="flex items-center justify-center rounded-lg border-2 border-green-500 px-2.5 py-1.5 text-sm font-medium leading-none text-green-500">
                    {formatInr(totalPrice)}
                  </div>
                </div>
              </div>
              <div className="flex flex-1 items-end justify-between text-sm">
                <p className="text-gray-500 dark:text-neutral-400">
                  Qty {newQty}
                </p>
                <a
                  href="/cart"
                  className="font-medium"
                  style={{ color: "#0284c7" }}
                >
                  View cart
                </a>
              </div>
            </div>
          </div>
        </div>
      ),
      { duration: 5000, position: "top-right", id: String(product.id) },
    );
  };

  return (
    <div className="product-card relative flex flex-col bg-transparent w-full">
      {/* Outer link — no z-index, same as ProductCard */}
      <a
        className="absolute inset-0"
        href={`/products/${product.handle}`}
        aria-label={product.name}
      />

      {/* Image container — z-index:1 via inline style, same technique as ProductCard */}
      <div
        className="group relative mx-auto w-full shrink-0 overflow-hidden rounded-3xl bg-neutral-50 dark:bg-neutral-800"
        style={{ zIndex: 1 }}
      >
        <a
          href={`/products/${product.handle}`}
          className="block aspect-[11/12] w-full"
        >
          <img
            src={product.image}
            alt={product.name}
            className="object-cover object-top w-full h-full"
          />
        </a>

        {/* "New in" badge — top left */}
        {product.badge !== false && product.badge !== null && (
          <div className="nc-shadow-lg rounded-full flex items-center justify-center absolute top-[12px] start-[12px] px-[10px] py-[6px] text-[12px] bg-white dark:bg-neutral-900 text-neutral-700 dark:text-white">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="1.5"
              stroke="currentColor"
              aria-hidden="true"
              className="w-[14px] h-[14px]"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09l2.846.813-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z"
              />
            </svg>
            <span className="ms-[4px] leading-none">{product.badge}</span>
          </div>
        )}

        {/* Heart toggle — top right, z-10 within z:1 container */}
        <button
          type="button"
          onClick={handleToggle}
          disabled={isPending}
          aria-label={isLiked ? "Remove from wishlist" : "Add to wishlist"}
          aria-pressed={isLiked}
          className="flex w-[36px] h-[36px] items-center justify-center rounded-full bg-white text-neutral-700 nc-shadow-lg dark:bg-neutral-900 dark:text-neutral-200 absolute top-[12px] end-[12px] z-10 cursor-pointer hover:scale-110 active:scale-95 transition-transform"
        >
          <svg
            className={`w-[20px] h-[20px] ${isLiked ? "text-red-500" : ""}`}
            viewBox="0 0 24 24"
            fill={isLiked ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
            />
          </svg>
        </button>

        {/* Hover action buttons — slide up on group-hover, same as ProductCard */}
        <div className="invisible absolute inset-x-1 bottom-0 flex justify-center gap-1.5 opacity-0 transition-all group-hover:visible group-hover:bottom-4 group-hover:opacity-100">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              notifyAddToCart();
            }}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-full bg-neutral-900 px-4 py-2 text-xs/normal text-white shadow-lg hover:bg-neutral-800 transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="1.5"
              stroke="currentColor"
              aria-hidden="true"
              data-slot="icon"
              className="-ml-1 size-3.5"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007ZM8.625 10.5a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm7.5 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z"
              />
            </svg>
            <span>Add to bag</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
            }}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-4 py-2 text-xs/normal text-neutral-950 shadow-lg hover:bg-neutral-50 transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="1.5"
              stroke="currentColor"
              aria-hidden="true"
              data-slot="icon"
              className="-ml-1 size-3.5"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15"
              />
            </svg>
            <span>Quick view</span>
          </button>
        </div>
      </div>

      {/* Product info */}
      <div className="space-y-[16px] px-[10px] pt-[20px] pb-[10px]">
        <div className="flex gap-[8px]">
          {product.colors.map((color, idx) => (
            <div
              key={idx}
              className="relative w-[16px] h-[16px] cursor-pointer overflow-hidden rounded-full"
            >
              <div
                className="absolute inset-0 z-0 rounded-full bg-cover ring-1 ring-neutral-900/20 dark:ring-white/20"
                style={{ backgroundColor: color }}
              />
            </div>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-start",
            textAlign: "left",
          }}
        >
          <h2
            className="nc-ProductCard__title font-semibold transition-colors"
            style={{
              color: "var(--text-main)",
              fontSize: "16px",
              lineHeight: "24px",
              fontFamily: "Poppins, sans-serif",
              margin: 0,
              padding: 0,
            }}
          >
            {product.name}
          </h2>
          <p
            style={{
              color: "var(--text-secondary)",
              fontSize: "14px",
              lineHeight: "20px",
              fontFamily: "Poppins, sans-serif",
              margin: "4px 0 0 0",
              padding: 0,
            }}
          >
            {product.variant || product.desc}
          </p>
        </div>

        <div
          className="flex items-end justify-between"
          style={{ marginTop: "16px" }}
        >
          <div
            className="flex items-center justify-center rounded-lg border-2 border-green-500 px-[8px] py-[4px] text-[14px] font-medium text-green-500"
            style={{ fontFamily: "Poppins, sans-serif" }}
          >
            <span className="leading-none">{formatInr(product.price)}</span>
          </div>
          {Number(product.reviews) > 0 ? (
            <div
              className="flex items-center text-neutral-500 dark:text-neutral-400 text-[14px] leading-none whitespace-nowrap"
              style={{ fontFamily: "Poppins, sans-serif" }}
            >
              <svg
                className="w-[16px] h-[16px] text-yellow-400"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
              </svg>
              <span className="ms-[4px]">
                {product.rating} ({product.reviews} {product.reviews === 1 ? "review" : "reviews"})
              </span>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function OrdersHistoryPanel() {
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const [orders, setOrders] = useState([]);
  const [historyStatus, setHistoryStatus] = useState("loading");
  const [historyError, setHistoryError] = useState(null);
  const [buyingOrderId, setBuyingOrderId] = useState(null);

  const fetchOrders = useCallback(() => {
    setHistoryStatus("loading");
    orderApi
      .history()
      .then((response) => {
        setOrders(Array.isArray(response.items) ? response.items : []);
        setHistoryStatus("succeeded");
      })
      .catch((error) => {
        setHistoryError(error.message ?? "Could not load order history.");
        setHistoryStatus("failed");
      });
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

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
        {historyStatus === "loading" ? (
          <p className="text-neutral-500 dark:text-neutral-400">
            Loading order history…
          </p>
        ) : null}

        {historyStatus === "failed" ? (
          <RailNotice
            status="failed"
            error="We’re having trouble loading this content."
            onRetry={fetchOrders}
          />
        ) : null}

        {historyStatus === "succeeded" && orders.length === 0 ? (
          <p className="text-neutral-500 dark:text-neutral-400">
            You have not placed any orders yet.
          </p>
        ) : null}

        {orders.map((order) => (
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
                    <img
                      src={item.imageUrl}
                      alt={item.productName}
                      className="h-full w-full object-cover object-top"
                    />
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
                        <div className="mt-0.5">
                          <div className="flex items-center rounded-lg border-2 border-green-500 py-1 px-2 md:py-1.5 md:px-2.5 text-sm font-medium text-green-500">
                            <span className="leading-none">
                              {moneyFormatter.format(Number(item.lineTotal))}
                            </span>
                          </div>
                        </div>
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
      </div>
    </div>
  );
}

function WishlistPanel() {
  const dispatch = useAppDispatch();
  const wishlistProducts = useAppSelector(selectWishlistItems);
  const wishlistStatus = useAppSelector(selectWishlistStatus);
  const pendingProductId = useAppSelector(selectWishlistPendingId);

  useEffect(() => {
    if (wishlistStatus === "idle") {
      dispatch(fetchWishlist());
    }
  }, [dispatch, wishlistStatus]);

  const isLoading = wishlistStatus === "loading" || wishlistStatus === "idle";
  const isPendingRemoval = Boolean(pendingProductId);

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

      {wishlistStatus === "failed" ? (
        <RailNotice
          status="failed"
          error="We’re having trouble loading this content."
          onRetry={() => dispatch(fetchWishlist())}
        />
      ) : isLoading || isPendingRemoval ? (
        <WishlistSkeleton count={wishlistProducts.length || 3} />
      ) : wishlistProducts.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-400">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-8 w-8"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
              />
            </svg>
          </div>
          <h3 className="mt-4 text-lg font-medium text-neutral-900 dark:text-neutral-100">
            Your wishlist is empty
          </h3>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            Explore products and tap the heart icon to save items here.
          </p>
          <a
            href="/shop"
            className="mt-6 inline-flex h-11 items-center justify-center rounded-full bg-neutral-900 px-6 text-sm font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
          >
            Explore products
          </a>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 md:gap-x-8 lg:grid-cols-3">
            {wishlistProducts.map((product) => (
              <WishlistProductCard key={product.id} product={product} />
            ))}
          </div>

          <div className="mt-2 flex items-center justify-center sm:mt-2">
            <button
              type="button"
              className="relative isolate inline-flex h-[46px] items-center justify-center gap-x-2 rounded-full border border-transparent bg-neutral-900 px-[23px] text-sm/6 font-medium text-white transition hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <span
                className="absolute left-1/2 top-1/2 size-[max(100%,2.75rem)] -translate-x-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <span>Show me more</span>
            </button>
          </div>
        </>
      )}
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
      toast.error("No changes to save.");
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
    <form className="text-left" onSubmit={handleSubmit}>
      <h1 className="text-2xl font-semibold text-neutral-900 sm:text-3xl dark:text-neutral-200">
        Account information
      </h1>

      <div className="mt-16 flex flex-col gap-10 md:flex-row md:items-start md:gap-20">
        <div className="relative h-32 w-32 shrink-0 overflow-hidden rounded-full">
          <img
            src={avatarSrc}
            alt={form.fullName || "Profile"}
            className="h-full w-full object-cover"
          />
          <div className={`absolute inset-0 flex cursor-pointer flex-col items-center justify-center bg-black/60 text-neutral-50 ${uploadingAvatar ? "opacity-80" : ""}`}>
            {uploadingAvatar ? (
              <span className="text-xs">Uploading…</span>
            ) : (
              <>
                <CameraIcon />
                <span className="mt-1 text-xs">Change Image</span>
              </>
            )}
          </div>
          <input
            ref={fileInputRef}
            aria-label="Choose File"
            className="absolute inset-0 cursor-pointer opacity-0"
            type="file"
            name="avatar"
            accept="image/jpeg,image/png,image/webp"
            disabled={uploadingAvatar}
            onChange={handleAvatarChange}
          />
        </div>

        <div className="w-full space-y-8">
          <div>
            <TextInput
              label="Full name"
              type="text"
              name="fullName"
              value={form.fullName}
              onChange={handleChange}
            />
            {fieldErrors.fullName ? <p className="mt-1 text-sm text-red-500">{fieldErrors.fullName}</p> : null}
          </div>
          <div>
            <TextInput
              label="Email"
              type="email"
              name="email"
              value={form.email}
              readOnly
              style={{ color: "#6b7280" }}
              icon={<FieldIcon type="mail" />}
            />
            <p className="mt-1 text-xs text-neutral-400 dark:text-neutral-500">Email cannot be changed here.</p>
          </div>
          <div>
            <TextInput
              label="Date of birth"
              type="date"
              name="dateOfBirth"
              value={form.dateOfBirth}
              onChange={handleChange}
              fieldClassName="w-[512px] max-w-full"
              controlHeightClass="h-[43.6px]"
              inputWidthClass="w-full flex-1"
              inputHeightClass="h-[43.6px]"
              icon={<FieldIcon type="calendar" />}
            />
            {fieldErrors.dateOfBirth ? <p className="mt-1 text-sm text-red-500">{fieldErrors.dateOfBirth}</p> : null}
          </div>
          <div>
            <TextInput
              label="Address"
              type="text"
              name="address"
              value={form.address}
              onChange={handleChange}
              icon={<FieldIcon type="location" />}
            />
            {fieldErrors.address ? <p className="mt-1 text-sm text-red-500">{fieldErrors.address}</p> : null}
          </div>

          <div>
            <GenderDropdown value={form.gender} onChange={handleChange} />
            {fieldErrors.gender ? <p className="mt-1 text-sm text-red-500">{fieldErrors.gender}</p> : null}
          </div>

          <div>
            <TextInput
              label="Phone number"
              type="tel"
              name="phone"
              value={form.phone}
              onChange={handleChange}
              iconLeftClass="left-[17px]"
              iconPaddingClass="pl-[42px]"
              icon={<FieldIcon type="phone" />}
            />
            {fieldErrors.phone ? <p className="mt-1 text-sm text-red-500">{fieldErrors.phone}</p> : null}
          </div>

          <label className="block text-left">
            <span className="block text-sm/6 font-medium text-neutral-950 select-none dark:text-white">
              About you
            </span>
            <textarea
              rows="5"
              name="aboutYou"
              value={form.aboutYou}
              onChange={handleChange}
              className="mt-2 w-full resize-none rounded-3xl border border-neutral-950/10 bg-white px-[13px] py-[9px] text-base/6 text-neutral-950 shadow-sm outline-none transition focus:border-transparent focus:ring-2 focus:ring-inset focus:ring-[#3b82f6] sm:text-sm/6 dark:border-white/10 dark:bg-white/5 dark:text-white"
              style={fieldTextStyle}
            />
            {fieldErrors.aboutYou ? <p className="mt-1 text-sm text-red-500">{fieldErrors.aboutYou}</p> : null}
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-[46px] w-[160.24px] items-center justify-center rounded-full bg-neutral-900 px-[16px] py-[11px] text-sm/6 font-medium whitespace-nowrap text-white transition hover:bg-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-white"
          >
            {saving ? "Saving…" : "Update account"}
          </button>
        </div>
      </div>
    </form>
  );
}

export default function Account({ initialTab = "Settings" }) {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();

  // ----- Profile data, fetched once on mount -----
  const [profile, setProfile] = useState(null);
  const [profileStatus, setProfileStatus] = useState("idle"); // idle | loading | succeeded | failed

  const fetchProfile = useCallback(() => {
    setProfileStatus("loading");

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
    if (path === "/account") return "Settings";
    return initialTab;
  };

  const activeTab = getTabFromPath(location.pathname);

  // Header summary line — shows real data when available, falls back gracefully.
  const headerName = profile?.fullName || "";

  return (
    <div className="nc-AccountPage min-h-screen bg-white font-[Poppins] text-neutral-950 dark:bg-neutral-950 dark:text-neutral-50">
      <div className="sticky top-0 z-50 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <Header height="79.2px" />
      </div>

      <main className="container">
        <div className="mt-14 sm:mt-20">
          <div className="mx-auto max-w-4xl">
            <section className="max-w-2xl text-left">
              <h1 className="text-3xl font-semibold xl:text-4xl">Account</h1>
              <span className="mt-4 block text-base text-neutral-500 sm:text-lg dark:text-neutral-400">
                {profileStatus === "loading" ? (
                  <span className="inline-block h-5 w-48 animate-pulse rounded bg-neutral-200 dark:bg-neutral-700" />
                ) : (
                  <span className="font-semibold text-neutral-950 dark:text-neutral-50">
                    {headerName}
                  </span>
                )}
              </span>
            </section>

            <hr className="mt-10 w-full border-t border-neutral-200 dark:border-neutral-800" />

            <div>
              <div className="hidden-scrollbar flex gap-x-8 overflow-x-auto md:gap-x-14">
                {tabs.map((tab) => (
                  <a
                    key={tab}
                    href={tabRoutes[tab]}
                    onClick={(event) => {
                      event.preventDefault();
                      navigate(tabRoutes[tab]);
                    }}
                    className={`block shrink-0 border-b-2 py-5 text-sm sm:text-base md:py-8 ${
                      activeTab === tab
                        ? "border-[#0ea5e9] font-medium text-neutral-950 dark:text-neutral-100"
                        : "border-transparent text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-neutral-100"
                    }`}
                  >
                    {tab}
                  </a>
                ))}
              </div>
            </div>

            <hr className="w-full border-t border-neutral-200 dark:border-neutral-800" />
          </div>
        </div>

        <div className="mx-auto max-w-4xl pt-14 pb-24 sm:pt-16 lg:pb-32">
          {activeTab === "Settings" ? (
            profileStatus === "loading" ? (
              <div className="space-y-6">
                <div className="h-8 w-64 animate-pulse rounded bg-neutral-200 dark:bg-neutral-700" />
                <div className="mt-16 flex flex-col gap-10 md:flex-row md:items-start md:gap-20">
                  <div className="h-32 w-32 shrink-0 animate-pulse rounded-full bg-neutral-200 dark:bg-neutral-700" />
                  <div className="w-full space-y-8">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="space-y-2">
                        <div className="h-4 w-24 animate-pulse rounded bg-neutral-200 dark:bg-neutral-700" />
                        <div className="h-11 w-full animate-pulse rounded-full bg-neutral-200 dark:bg-neutral-700" />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : profileStatus === "failed" ? (
              <RailNotice
                status="failed"
                error="We’re having trouble loading this content."
                onRetry={fetchProfile}
              />
            ) : (
              <SettingsPanel profile={profile} setProfile={setProfile} />
            )
          ) : null}

          {activeTab === "Wishlists" ? <WishlistPanel /> : null}

          {activeTab === "Orders history" ? <OrdersHistoryPanel /> : null}

          {activeTab === "Change password" ? <ChangePasswordPanel /> : null}

          {activeTab === "Billing" ? <BillingPanel /> : null}
        </div>
      </main>

      <Footer />
    </div>
  );
}
