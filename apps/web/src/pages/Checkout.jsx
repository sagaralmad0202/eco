import { useEffect, useState, useCallback } from "react";
import { formatDeliveryDates } from "../utils/delivery";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import Header from "../components/layout/Header";
import Footer from "../components/layout/Footer";
import AddAddressModal from "../components/account/AddAddressModal";
import PriceDetails from "../components/cart/PriceDetails";
import TaxesShippingModal from "../components/cart/TaxesShippingModal";
import { useCart } from "../hooks/useCart";
import { useAppSelector } from "../redux/hooks";
import { selectUser } from "../redux/slices/authSlice";
import { removeCartItem, updateCartItem } from "../redux/slices/cartSlice";
import accountApi from "../services/accountApi";
import addressApi from "../services/addressApi";
import { loadRazorpayCheckout } from "../services/razorpayCheckout";
import {
  placeOrder,
  createPayment,
  confirmPayment,
  endPaymentAttempt,
  leaveOrder,
  resolveBeforePaying,
  unconfirmedPayment,
} from "../services/checkoutFlow";
import { clearCheckoutSession } from "../services/checkoutSession";
import { useAsyncAction } from "../hooks/useAsyncAction";
import { useDiscountCode } from "../hooks/useDiscountCode";
import { useSlowFlag } from "../hooks/useSlowFlag";
import RailNotice from "../components/common/RailNotice";
import Thumb from "../components/common/Thumb";
import QuantitySelect from "../components/cart/QuantitySelect";
import PriceTag from "../components/product/PriceTag";
import { CheckoutContentSkeleton } from "../components/skeletons/CheckoutSkeleton";

const PENDING_ORDER_KEY = "razorpay_pending_order";

// The cards on the left, by the id of their element. One is open at a time.
const CONTACT = "ContactInfo";
const SHIPPING = "ShippingAddress";
const PAYMENT = "PaymentMethod";

const fieldElementIds = {
  email: "email-address",
  firstName: "first-name",
  phone: "phone-number",
  address: "address",
  city: "city",
  stateProvince: "state",
  postalCode: "postal-code",
};

const addressApiFieldMap = {
  fullName: "firstName",
  phone: "phone",
  line1: "address",
  city: "city",
  state: "stateProvince",
  postalCode: "postalCode",
};

const emptyForm = {
  firstName: "",
  lastName: "",
  address: "",
  aptSuite: "",
  city: "",
  country: "IN",
  stateProvince: "",
  postalCode: "",
  addressType: "Home",
  phone: "",
  email: "",
};

const tidy = (text) => String(text ?? "").trim().replace(/\s+/g, " ");
/** "+91 98765 43210" as the ten digits that are saved. */
const tenDigits = (phone) => String(phone ?? "").replace(/\D/g, "").slice(-10);

/** The typed address, as it is saved. */
const toAddress = (form) => ({
  fullName: tidy(`${form.firstName} ${form.lastName}`),
  phone: tenDigits(form.phone),
  line1: tidy(form.address),
  line2: tidy(form.aptSuite),
  city: tidy(form.city),
  state: tidy(form.stateProvince),
  postalCode: tidy(form.postalCode),
});

/** A saved address, as the fields of the form. */
const toForm = (address) => {
  const [firstName, ...lastName] = tidy(address.fullName).split(" ");
  return {
    firstName,
    lastName: lastName.join(" "),
    address: address.line1 ?? "",
    aptSuite: address.line2 ?? "",
    city: address.city ?? "",
    country: address.country || "IN",
    stateProvince: address.state ?? "",
    postalCode: address.postalCode ?? "",
    addressType: "Home",
    phone: tenDigits(address.phone),
  };
};

/** Two addresses that say the same have the same text. */
const addressText = (form) => Object.values(toAddress(form)).join("\n");

function validateShippingForm(form) {
  const errors = [];
  const { fullName, phone } = toAddress(form);
  const email = form.email.trim();

  if (!/^[6-9]\d{9}$/.test(phone)) {
    errors.push({
      field: "phone",
      message: "Enter a valid 10-digit Indian mobile number.",
    });
  }
  if (email && !/^\S+@\S+\.\S+$/.test(email)) {
    errors.push({ field: "email", message: "Enter a valid email address." });
  }
  if (fullName.length < 2) {
    errors.push({ field: "firstName", message: "Enter the recipient's name." });
  }
  if (form.address.trim().length < 5) {
    errors.push({ field: "address", message: "Enter the street address." });
  }
  if (form.city.trim().length < 2) {
    errors.push({ field: "city", message: "Enter the city." });
  }
  if (form.stateProvince.trim().length < 2) {
    errors.push({ field: "stateProvince", message: "Enter the state." });
  }
  if (!/^[1-9]\d{5}$/.test(form.postalCode.trim())) {
    errors.push({
      field: "postalCode",
      message: "Enter a valid 6-digit Indian PIN code.",
    });
  }

  return errors;
}

const sectionOf = (field) =>
  field === "phone" || field === "email" ? CONTACT : SHIPPING;

const isComplete = (form, section) =>
  !validateShippingForm(form).some(({ field }) => sectionOf(field) === section);

/** The first card that still needs something, or the payment when none does. */
const firstUnfinished = (form) =>
  [CONTACT, SHIPPING].find((section) => !isComplete(form, section)) ?? PAYMENT;

const scrollStyle = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "instant"
    : "smooth";

/** Goes to a card that was just opened, unless its start can be read already. */
function revealCard(section) {
  requestAnimationFrame(() => {
    const card = document.getElementById(section);
    if (!card) return;
    card.focus({ preventScroll: true });
    const { top } = card.getBoundingClientRect();
    const belowHeader = parseFloat(getComputedStyle(card).scrollMarginTop) || 0;
    if (top >= belowHeader - 20 && top < window.innerHeight / 2) return;
    card.scrollIntoView({ block: "start", behavior: scrollStyle() });
  });
}

/** Goes to a field that needs attention and puts the cursor in it. */
function revealField(id) {
  requestAnimationFrame(() => {
    const field = document.getElementById(id);
    field?.scrollIntoView({ block: "center", behavior: scrollStyle() });
    field?.focus({ preventScroll: true });
  });
}

/**
 * Keeps the end of the order summary, with the Pay button, on the screen: a
 * summary taller than the screen stops when its end is in view, not its start.
 */
function stickWithEndInView(node) {
  if (!node) return undefined;
  const place = () => {
    const room = window.innerHeight - node.offsetHeight - 16;
    node.style.top = room < 112 ? `${room}px` : "";
  };
  const observer = new ResizeObserver(place);
  observer.observe(node);
  window.addEventListener("resize", place);
  return () => {
    observer.disconnect();
    window.removeEventListener("resize", place);
  };
}

/** What has to change about a line of the bag before it can be ordered. */
function stockNote(item) {
  if (item.unavailable) {
    return "No longer available. Please remove it to continue.";
  }
  if (!item.exceedsStock) return null;
  return item.stock > 0
    ? `Only ${item.stock} left. Please lower the quantity to continue.`
    : "Sold out. Please remove it to continue.";
}

const paymentLabels = {
  idle: "Pay with Razorpay",
  creating_order: "Creating order…",
  creating_payment: "Starting secure payment…",
  opening: "Opening Razorpay…",
  verifying: "Verifying payment…",
  recovering: "Checking payment status…",
  processing: "Awaiting payment capture…",
  // Razorpay reported success but we couldn't confirm it: never "Retry payment".
  unconfirmed: "Check payment status",
  failed: "Retry payment",
};

const formatInr = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(Number(value ?? 0));

function readPendingOrder() {
  try {
    const saved = sessionStorage.getItem(PENDING_ORDER_KEY);
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

function createCartFingerprint(items) {
  return items
    .map((item) => `${item.variantId}:${item.quantity}`)
    .sort()
    .join("|");
}

/** The saved addresses, or null when they can't be loaded: typing one still works. */
async function loadAddresses() {
  try {
    const response = await addressApi.list();
    return Array.isArray(response.data) ? response.data : [];
  } catch (error) {
    console.warn("Failed to load addresses:", error);
    return null;
  }
}

/** For a first order: what the customer's account says about them. */
async function loadProfile() {
  try {
    return (await accountApi.getProfile()).data.user;
  } catch {
    return null; // they can type it
  }
}

/** The tick beside the title of a finished card. */
function DoneTick({ className = "" }) {
  return (
    <svg
      role="img"
      aria-label="Done"
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      color="currentColor"
      className={`mb-1 text-sky-500 ${className}`}
    >
      <path
        d="M5 13l4 4L19 7"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></path>
    </svg>
  );
}

function CheckoutAlert({ children }) {
  return (
    <div
      role="alert"
      className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/80 px-4 py-3 text-left text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200"
    >
      <svg
        className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 5Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
          clipRule="evenodd"
        />
      </svg>
      <span>{children}</span>
    </div>
  );
}

/** "Email me news and offers": the customer's own setting, saved when it is changed. */
function NewsChoice() {
  const [isWanted, setIsWanted] = useState(null); // null until the server has said
  useEffect(() => {
    let active = true;
    accountApi
      .getPrivacy()
      .then(({ data }) => active && setIsWanted(data.marketing.granted))
      .catch(() => {}); // the box then stays as it is: nothing is known to change
    return () => {
      active = false;
    };
  }, []);

  const change = async (event) => {
    const wanted = event.target.checked;
    setIsWanted(wanted);
    try {
      await accountApi.setMarketing(wanted);
    } catch (error) {
      setIsWanted(!wanted);
      toast.error(error.userMessage ?? "Could not save your choice. Please try again.");
    }
  };

  return (
    <div className="flex items-center gap-x-3 text-left">
      <input
        id="email-offers"
        type="checkbox"
        className="h-5 w-5 rounded border border-line-control bg-white text-neutral-900 focus:ring-neutral-900 accent-neutral-900 cursor-pointer dark:bg-neutral-900"
        checked={isWanted ?? false}
        disabled={isWanted === null}
        onChange={change}
      />
      <label
        htmlFor="email-offers"
        className="text-sm font-medium text-neutral-900 dark:text-neutral-200 cursor-pointer select-none"
      >
        Email me news and offers
      </label>
    </div>
  );
}

function EmptyBag() {
  return (
    <div className="mt-10 flex flex-col items-center justify-center text-center py-12">
      <div className="flex items-center justify-center w-20 h-20 rounded-full bg-neutral-100 dark:bg-neutral-800 mb-5">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="32"
          height="32"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className="text-neutral-400 dark:text-neutral-500"
        >
          <path
            d="M7.5 7.67001V6.70001C7.5 4.45001 9.31 2.24001 11.56 2.03001C14.24 1.77001 16.5 3.88001 16.5 6.51001V7.89001"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M9 22H15C19.02 22 19.74 20.39 19.95 18.43L20.7 12.43C20.97 9.99 20.27 8 16 8H8C3.73 8 3.03 9.99 3.3 12.43L4.05 18.43C4.26 20.39 4.98 22 9 22Z"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M15.4955 12H15.5045"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
          <path
            d="M8.49451 12H8.50349"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      </div>
      <h4 className="text-base font-semibold text-neutral-900 dark:text-neutral-100 mb-1.5">
        Your cart is empty
      </h4>
      <p className="text-sm text-neutral-500 dark:text-neutral-400 mb-6">
        Add items to your cart to checkout
      </p>
      <Link
        to="/shop"
        className="inline-flex items-center justify-center rounded-full bg-neutral-900 dark:bg-neutral-100 px-6 py-3 text-sm font-medium text-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors"
      >
        Continue Shopping
      </Link>
    </div>
  );
}

export default function Checkout() {
  const navigate = useNavigate();
  const user = useAppSelector(selectUser);
  const {
    items,
    updateQuantity: setQuantity,
    changeQuantity,
    removeFromCart,
    subtotalString,
    amounts: bagAmounts,
    delivery,
    issues,
    refreshCart,
    flushPendingUpdates,
    isComing: isCartComing,
    hasFailed: hasCartFailed,
  } = useCart();
  const [addressId, setAddressId] = useState(null);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [addressesStatus, setAddressesStatus] = useState("loading");
  const [addressesTry, setAddressesTry] = useState(1);
  const [isAddAddressModalOpen, setIsAddAddressModalOpen] = useState(false);
  const [openSection, setOpenSection] = useState(SHIPPING);
  // How things were when the open card was opened: Cancel goes back to it.
  const [before, setBefore] = useState({ back: null, form: emptyForm, addressId: null });
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [addressError, setAddressError] = useState(null);
  const [paymentPhase, setPaymentPhase] = useState("idle");
  // { text, attempt }: a message about an attempt goes away with that attempt.
  const [paymentError, setPaymentError] = useState(null);
  const [payPlace, setPayPlace] = useState("summary"); // which Pay button was pressed
  const [shippingErrors, setShippingErrors] = useState({});
  const [pendingOrder, setPendingOrder] = useState(() => {
    const saved = readPendingOrder();
    return saved?.userId === user?.id ? saved : null;
  });
  // The order with a payment that Razorpay confirmed and our server did not yet.
  const [unconfirmedId, setUnconfirmedId] = useState(() =>
    unconfirmedPayment(pendingOrder?.id) ? pendingOrder?.id : null,
  );
  const discount = useDiscountCode({
    initial: pendingOrder?.typedCode
      ? { code: pendingOrder?.typedCode, quote: pendingOrder }
      : null,
    subtotal: subtotalString,
    flushPendingUpdates,
    refreshCart,
  });
  const [isTaxShippingModalOpen, setIsTaxShippingModalOpen] = useState(false);
  const [taxShippingModalTab, setTaxShippingModalTab] = useState("shipping");

  const openShippingModal = (e) => {
    e?.preventDefault?.();
    setTaxShippingModalTab("shipping");
    setIsTaxShippingModalOpen(true);
  };

  const openTaxesModal = (e) => {
    e?.preventDefault?.();
    setTaxShippingModalTab("taxes");
    setIsTaxShippingModalOpen(true);
  };
  const [shippingForm, setShippingForm] = useState({
    ...emptyForm,
    email: user?.email ?? "",
  });

  const isPaymentBusy = [
    "creating_order",
    "creating_payment",
    "opening",
    "verifying",
    "recovering",
  ].includes(paymentPhase);
  const cartFingerprint = createCartFingerprint(items);
  // What an order placed now would hold: this bag, this address, this code.
  const attemptWith = (code) =>
    JSON.stringify([cartFingerprint, addressText(shippingForm), code ?? ""]);
  const attempt = attemptWith(discount.code);
  // An order that waits for its payment is resumed only for exactly that. One
  // that may be paid already comes first, whatever was changed since.
  const activePendingOrder =
    pendingOrder?.attempt === attempt || pendingOrder?.id === unconfirmedId
      ? pendingOrder
      : null;
  const isUnconfirmed = Boolean(activePendingOrder) && activePendingOrder?.id === unconfirmedId;

  const savedAddress = savedAddresses.find(({ id }) => id === addressId);
  const isAddressSaved =
    Boolean(savedAddress) && addressText(toForm(savedAddress)) === addressText(shippingForm);

  const applyAddress = useCallback((address) => {
    if (!address) return;
    setAddressId(address.id);
    setShippingForm((current) => ({ ...current, ...toForm(address) }));
    setShippingErrors({});
    setAddressError(null);
    setIsEditingAddress(false);
  }, []);

  const handleAddressCreated = (newAddress) => {
    if (!newAddress) return;
    setSavedAddresses((prev) => [
      newAddress,
      ...prev.filter((a) => a.id !== newAddress.id),
    ]);
    applyAddress(newAddress);
    loadAddresses().then((list) => list && setSavedAddresses(list));
  };

  useEffect(() => {
    let active = true;

    const load = async () => {
      const list = await loadAddresses();
      const profile = list?.length === 0 ? await loadProfile() : null;
      if (!active) return;
      setAddressesStatus(list ? "ready" : "failed");
      if (!list) return;
      setSavedAddresses(list);
      // After a reload, the address of the order that still waits for its payment.
      const waitingFor = readPendingOrder()?.addressId;
      const address = list.find(({ id }) => id === waitingFor) ?? list[0];
      const form = {
        ...emptyForm,
        email: user?.email ?? "",
        ...toForm(address ?? { fullName: user?.fullName, phone: profile?.phone }),
      };
      setAddressId(address?.id ?? null);
      setShippingForm(form);
      setBefore({ back: null, form, addressId: address?.id ?? null });
      // An address that was saved before is still shown, to be confirmed.
      setOpenSection(isComplete(form, CONTACT) ? SHIPPING : CONTACT);
    };
    load();

    return () => {
      active = false;
    };
  }, [user?.email, user?.fullName, addressesTry]);

  const loadAddressesAgain = () => {
    setAddressesStatus("loading");
    setAddressesTry((n) => n + 1);
  };

  // Ready before the customer pays, so Razorpay opens at once. If it fails now,
  // the Pay button loads it again.
  useEffect(() => {
    loadRazorpayCheckout().catch(() => {});
  }, []);

  /** Opens a card. `back` is the card that Cancel returns to. */
  const goTo = (section, back = null) => {
    setBefore({ back, form: shippingForm, addressId });
    setAddressError(null);
    setOpenSection(section);
    revealCard(section);
  };

  /** Cancel: puts back what the open card said before and leaves it. */
  const cancelEdit = () => {
    const { back, form, addressId: earlierId } = before;
    const section = back ?? firstUnfinished(form);
    setShippingForm(form);
    setAddressId(earlierId);
    setShippingErrors({});
    setAddressError(null);
    setIsEditingAddress(false);
    setBefore({ back: null, form, addressId: earlierId });
    setOpenSection(section);
    revealCard(section);
  };

  const updateShippingField = (field, value) => {
    setShippingForm((current) => ({ ...current, [field]: value }));
    setAddressError(null);
    setShippingErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  /** Shows the errors at their fields and goes to the first, in the open card if it has one. */
  const revealShippingError = (errors) => {
    const first =
      errors.find(({ field }) => sectionOf(field) === openSection) ?? errors[0];
    const section = sectionOf(first.field);

    setShippingErrors(
      Object.fromEntries(errors.map(({ field, message }) => [field, message])),
    );
    setPaymentPhase("idle");
    if (section !== openSection) {
      setBefore({ back: null, form: shippingForm, addressId });
      setOpenSection(section);
    }
    if (section === SHIPPING) setIsEditingAddress(true);
    revealField(fieldElementIds[first.field]);
  };

  const validateAndRevealShipping = (section) => {
    const errors = validateShippingForm(shippingForm).filter(
      ({ field }) => !section || sectionOf(field) === section,
    );
    if (errors.length === 0) {
      setShippingErrors({});
      return true;
    }

    revealShippingError(errors);
    return false;
  };

  /** What the server did not accept about the address, at its fields. False when it was something else. */
  const revealServerErrors = (error) => {
    const errors = (error.fieldErrors ?? [])
      .map(({ field, message }) => ({
        field: addressApiFieldMap[field],
        message,
      }))
      .filter(({ field }) => field);
    if (errors.length > 0) revealShippingError(errors);
    return errors.length > 0;
  };

  /** Saves the address if it is new or was edited. Resolves with its id. */
  const ensureAddress = async () => {
    if (isAddressSaved) return addressId;

    const { line2, ...address } = toAddress(shippingForm);
    const { data } = savedAddress
      ? await addressApi.update(addressId, { ...address, line2 })
      : await addressApi.create({
          type: "SHIPPING",
          ...address,
          ...(line2 ? { line2 } : {}),
          country: "IN",
        });
    setAddressId(data.id);
    setSavedAddresses((list) =>
      list.some(({ id }) => id === data.id)
        ? list.map((saved) => (saved.id === data.id ? data : saved))
        : [data, ...list],
    );
    return data.id;
  };

  const { run: saveAndContinue, pending: isSavingAddress } = useAsyncAction(async () => {
    setAddressError(null);
    try {
      await ensureAddress();
    } catch (error) {
      if (!revealServerErrors(error)) {
        setAddressError(error.userMessage ?? "We couldn't save this address. Please try again.");
      }
      return;
    }
    setIsEditingAddress(false);
    goTo(PAYMENT);
  });
  const continueToPayment = () => {
    if (validateAndRevealShipping()) saveAndContinue();
  };

  const forgetPendingOrder = () => {
    sessionStorage.removeItem(PENDING_ORDER_KEY);
    setPendingOrder(null);
  };

  const finishVerifiedPayment = async (order, verification) => {
    const { confirmed, refundRequired } = verification;
    if (!confirmed && !refundRequired) {
      // Authorized, not captured yet. The money is reserved; paying again
      // would double it. The button now re-checks status instead.
      setUnconfirmedId(unconfirmedPayment(order.id) ? order.id : null);
      setPaymentPhase("processing");
      setPaymentError({
        text: "Payment is authorized and awaiting capture. You can retry verification shortly.",
        attempt,
      });
      return;
    }

    forgetPendingOrder();
    clearCheckoutSession();
    try {
      await refreshCart();
    } catch {
      // Payment verification succeeded, so a cart refresh must not delay the redirect.
    }
    navigate("/orders", { replace: true });
    // Same id as the live message about the same order, which may come a moment
    // later and then takes this one's place.
    const message = { id: "notification", duration: 7000 };
    if (confirmed) {
      toast.success("Payment received. Your order is confirmed.", message);
    } else {
      toast.error(
        "Your payment arrived too late to confirm the order. We will check your refund.",
        message,
      );
    }
  };

  /**
   * The bag, the address or the code was changed after this order was placed, so
   * a new order takes its place. Unless it was paid after all: then nothing is
   * left to pay. Resolves with true when the checkout ends here.
   */
  const giveUpPendingOrder = async (order) => {
    try {
      const state = await leaveOrder(order.id);
      if (state.action !== "cancelled") {
        await finishVerifiedPayment(order, state.verification);
        return true;
      }
    } catch (error) {
      if (error.status !== 404) throw error;
    }
    forgetPendingOrder();
    return false;
  };

  const [paymentRun, setPaymentRun] = useState(0);
  const showCheckStatus = paymentPhase === "idle" && isUnconfirmed;
  const payButtonLabel =
    isUnconfirmed && ["idle", "failed"].includes(paymentPhase)
      ? paymentLabels.unconfirmed
      : paymentPhase === "failed" && !activePendingOrder
        ? paymentLabels.idle // nothing to retry: this would be a new order
        : (paymentLabels[paymentPhase] ?? paymentLabels.idle);

  // Every Pay click runs this at most once at a time (useAsyncAction's ref
  // guard), so two clicks in the same tick cannot both create an order.
  // isPaymentBusy additionally covers the Razorpay handler, which runs
  // after this function has returned.
  const startPayment = async (place) => {
    if (isPaymentBusy) return;
    setPayPlace(place);
    let thisAttempt = attempt;
    const fail = (text) => setPaymentError({ text, attempt: thisAttempt });
    // Read now, not from the last render: a payment in limbo always comes first.
    let internalOrder = unconfirmedPayment(pendingOrder?.id) ? pendingOrder : activePendingOrder;

    if (!internalOrder) {
      if (items.length === 0) {
        fail("Your cart is empty.");
        return;
      }
      if (issues.length > 0) {
        fail("Some items in your bag need a change before you can pay. See the note beside them.");
        document
          .getElementById(`bag-line-${issues[0]?.id}`)
          ?.scrollIntoView({ block: "center", behavior: scrollStyle() });
        return;
      }
      if (!validateAndRevealShipping()) return;
    }

    setPaymentError(null);
    setPaymentRun((n) => n + 1);
    const checkoutScript = loadRazorpayCheckout();
    // Waited for below. Until then a failure must not count as unhandled.
    checkoutScript.catch(() => {});
    let step = "start";

    try {
      if (pendingOrder && !internalOrder) {
        step = "recover";
        setPaymentPhase("recovering");
        if (await giveUpPendingOrder(pendingOrder)) return;
      }

      if (internalOrder) {
        // An order already exists (Retry, reload, dismissed modal). Before
        // offering Razorpay again, ask the server whether money moved.
        step = "recover";
        setPaymentPhase("recovering");
        const state = await resolveBeforePaying(internalOrder.id);
        if (state.action === "done" || state.action === "wait") {
          await finishVerifiedPayment(internalOrder, state.verification);
          return;
        }
        setUnconfirmedId(null);
        if (state.action === "cancelled") {
          forgetPendingOrder();
          setPaymentPhase("failed");
          fail(
            "This order expired before it was paid. Your bag is unchanged — please place the order again.",
          );
          return;
        }
      } else {
        step = "order";
        setPaymentPhase("creating_order");
        // The order is made from the bag on the server, so a quantity changed
        // just now has to be there first. If it was refused, the line shows its
        // old quantity again and a message says why.
        const updates = await flushPendingUpdates();
        if (updates.some(updateCartItem.rejected.match)) {
          setPaymentPhase("idle");
          return;
        }
        const { ok: isCodeFine, code } = await discount.codeForOrder();
        if (!isCodeFine) {
          setPaymentPhase("idle");
          revealField("discount-code");
          return;
        }
        thisAttempt = attemptWith(code);
        const resolvedAddressId = await ensureAddress();
        // Same cart + address + coupon = same Idempotency-Key, so a re-click
        // after a timeout returns the first order instead of a second one.
        internalOrder = await placeOrder({
          cartFingerprint,
          addressId: resolvedAddressId,
          address: addressText(shippingForm),
          couponCode: code,
        });
        const resumable = {
          id: internalOrder.id,
          orderNumber: internalOrder.orderNumber,
          listingPrice: bagAmounts.listingPrice,
          subtotal: internalOrder.subtotal,
          discount: internalOrder.discount,
          shippingFee: internalOrder.shippingFee,
          tax: internalOrder.tax,
          includedTax: internalOrder.includedTax,
          taxes: internalOrder.taxes,
          total: internalOrder.total,
          couponCode: internalOrder.couponCode,
          typedCode: code,
          userId: user?.id,
          addressId: resolvedAddressId,
          attempt: thisAttempt,
        };
        sessionStorage.setItem(PENDING_ORDER_KEY, JSON.stringify(resumable));
        setPendingOrder(resumable);
      }

      step = "payment";
      setPaymentPhase("creating_payment");
      // Amount, currency and order id all come from the server's response;
      // nothing the browser holds decides what is charged.
      const [RazorpayCheckout, checkout] = await Promise.all([
        checkoutScript,
        createPayment(internalOrder.id),
      ]);

      if (checkout.reconciled) {
        await finishVerifiedPayment(internalOrder, checkout);
        return;
      }

      setPaymentPhase("opening");
      const { fullName, phone: contact } = toAddress(shippingForm);
      let declined = null;
      const razorpay = new RazorpayCheckout({
        key: checkout.keyId,
        amount: checkout.amount,
        currency: checkout.currency,
        name: "eco",
        description: `Payment for ${checkout.orderNumber}`,
        order_id: checkout.razorpayOrderId,
        prefill: {
          name: fullName,
          email: shippingForm.email.trim() || user?.email || "",
          contact: contact ? `+91${contact}` : "",
        },
        notes: { internalOrderId: internalOrder.id },
        theme: { color: "#1a3f7a" },
        handler: async (result) => {
          setPaymentPhase("verifying");
          try {
            const verification = await confirmPayment(internalOrder.id, result);
            await finishVerifiedPayment(internalOrder, verification);
          } catch (error) {
            if (unconfirmedPayment(internalOrder.id)) {
              setUnconfirmedId(internalOrder.id);
              // We could not reach the server, but the customer may well
              // have been charged. The next click re-checks the order and
              // re-verifies THIS payment; it never opens Razorpay again.
              setPaymentPhase("unconfirmed");
              fail(
                "We received your payment but couldn't confirm it yet. Please don't pay again — tap “Check payment status”.",
              );
            } else {
              setPaymentPhase("failed");
              fail(error.userMessage ?? error.message);
            }
          }
        },
        modal: {
          ondismiss: () => {
            endPaymentAttempt(internalOrder.id);
            setPaymentPhase("failed");
            fail(
              declined ??
                "Payment was cancelled. Please try again to complete your order.",
            );
          },
        },
      });

      razorpay.on("payment.failed", (response) => {
        endPaymentAttempt(internalOrder.id);
        declined =
          response.error?.description ??
          "Payment could not be completed. Please try again or use another payment method.";
        setPaymentPhase("failed");
        fail(declined);
      });
      razorpay.open();
    } catch (error) {
      if (revealServerErrors(error)) return;
      // The price or the stock may have changed: the lines then say so.
      if (step === "order") refreshCart();

      setPaymentPhase("failed");
      fail(
        step === "recover"
          ? "We couldn't check your payment status. Please retry — you won't be charged twice."
          : (error.userMessage ?? error.message ?? "Could not start payment. Please retry."),
      );
    }
  };

  const { run: runPayment, pending: paymentStarting } = useAsyncAction(startPayment);
  // Nothing the order is made of changes while it is being placed and paid.
  const isPaying = isPaymentBusy || paymentStarting;
  const paymentDisabled = isPaying || isSavingAddress;
  // "Payment is taking longer than usual" after 3s in any server-bound
  // phase. Not while Razorpay's modal is open: that's the customer typing.
  const slowPaymentKey =
    isPaying && paymentPhase !== "opening"
      ? `${paymentRun}:${paymentPhase}`
      : null;
  const paymentSlow = useSlowFlag(slowPaymentKey);

  // Deltas are applied to the latest intended quantity inside useCart (not
  // this render's item.quantity), so fast clicks are never lost.
  const updateQuantity = (id, delta) => {
    changeQuantity(id, delta);
  };

  const removeItem = async (id) => {
    const result = await removeFromCart(id);
    if (removeCartItem.rejected.match(result)) {
      toast.error(result.payload || "Could not remove item from cart. Please try again.");
    }
  };

  // The amounts of the order that waits for its payment, or of the bag with the
  // code that was applied, or of the bag as it is (with any automatic offer).
  const amounts = { ...bagAmounts, ...(activePendingOrder ?? discount.quote) };
  const shownPaymentError =
    paymentError?.attempt === attempt || isUnconfirmed ? paymentError?.text : null;
  const isContactComplete = isComplete(shippingForm, CONTACT);
  const isShippingComplete = isComplete(shippingForm, SHIPPING);
  const typedEmail = shippingForm.email.trim().toLowerCase();
  const isOtherEmail = typedEmail !== "" && typedEmail !== user?.email?.toLowerCase();
  const recipientName =
    `${shippingForm.firstName} ${shippingForm.lastName}`.trim() ||
    user?.fullName ||
    "Recipient name required";
  const shippingSummary = [
    shippingForm.address,
    shippingForm.city,
    shippingForm.stateProvince,
    shippingForm.postalCode,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="nc-CheckoutPage">
      <div className="sticky top-0 z-50 bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-700">
        <Header height="79.2px" />
      </div>

      <main className="container px-4 sm:px-8 py-8 sm:py-16 lg:pt-20 lg:pb-28">
        {/* Heading + Breadcrumb */}
        <div className="mb-6 sm:mb-16">
          <h1 className="mb-3.5 sm:mb-5 block text-3xl font-semibold lg:text-4xl">
            Checkout
          </h1>
          <nav
            aria-label="Breadcrumb"
            className="text-xs font-medium text-neutral-900 sm:text-sm/6 dark:text-neutral-300"
          >
            <ol
              role="list"
              className="flex flex-wrap items-center gap-1 sm:gap-3.5"
            >
              <li>
                <div className="flex items-center gap-1 sm:gap-3.5">
                  <Link
                    to="/"
                    className="text-neutral-900 dark:text-neutral-300 hover:text-neutral-600"
                  >
                    Home
                  </Link>
                  <span className="sm:hidden text-neutral-400 dark:text-neutral-500 select-none mx-2">
                    /
                  </span>
                  <svg
                    viewBox="0 0 6 20"
                    aria-hidden="true"
                    className="hidden sm:block h-5 w-auto text-neutral-400 dark:text-neutral-500"
                  >
                    <path
                      d="M4.878 4.34L1.122 16.536"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              </li>
              <li>
                <div className="flex items-center gap-1 sm:gap-3.5">
                  <Link
                    to="/cart"
                    className="text-neutral-900 dark:text-neutral-300 hover:text-neutral-600"
                  >
                    Cart
                  </Link>
                  <span className="sm:hidden text-neutral-400 dark:text-neutral-500 select-none mx-2">
                    /
                  </span>
                  <svg
                    viewBox="0 0 6 20"
                    aria-hidden="true"
                    className="hidden sm:block h-5 w-auto text-neutral-400 dark:text-neutral-500"
                  >
                    <path
                      d="M4.878 4.34L1.122 16.536"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              </li>
              <li>
                <span
                  aria-current="page"
                  className="text-neutral-500 dark:text-neutral-400 ml-1 sm:ml-0"
                >
                  Checkout
                </span>
              </li>
            </ol>
          </nav>
        </div>

        {/* Two-column layout. The bag and the addresses are asked for at the same
            time; a form shown before they are here would be pushed down later. */}
        {isCartComing || addressesStatus === "loading" ? (
          <CheckoutContentSkeleton />
        ) : hasCartFailed ? (
          <RailNotice status="failed" error="We’re having trouble loading your cart." onRetry={refreshCart} />
        ) : items.length === 0 && !activePendingOrder ? (
          <EmptyBag />
        ) : addressesStatus === "failed" ? (
          <RailNotice status="failed" error="We’re having trouble loading your addresses." onRetry={loadAddressesAgain} />
        ) : (
        <div className="flex flex-col lg:flex-row">
          {/* Left: Form */}
          <div className="flex-1">
            <div className="space-y-8">
              {/* ── CONTACT INFORMATION ── */}
              <div
                id={CONTACT}
                tabIndex={-1}
                inert={isPaying}
                className="scroll-mt-24 rounded-xl border border-neutral-200 outline-none dark:border-neutral-700"
              >
                <div className="flex flex-col items-start gap-5 p-5 sm:flex-row sm:p-6">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    color="currentColor"
                    className="shrink-0 sm:mt-1.5"
                  >
                    <path
                      d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    ></path>
                    <path
                      d="M14.75 9.5C14.75 11.0188 13.5188 12.25 12 12.25C10.4812 12.25 9.25 11.0188 9.25 9.5C9.25 7.98122 10.4812 6.75 12 6.75C13.5188 6.75 14.75 7.98122 14.75 9.5Z"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    ></path>
                    <path
                      d="M5.49994 19.0001L6.06034 18.0194C6.95055 16.4616 8.60727 15.5001 10.4016 15.5001H13.5983C15.3926 15.5001 17.0493 16.4616 17.9395 18.0194L18.4999 19.0001"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.5"
                    ></path>
                  </svg>
                  <div className="min-w-0 wrap-anywhere sm:pl-3">
                    <h3 className="flex items-center gap-3 text-neutral-700 dark:text-neutral-400">
                      <span className="tracking-tight uppercase">
                        Contact information
                      </span>
                      {isContactComplete ? <DoneTick /> : null}
                    </h3>
                    <div className="mt-1 text-sm font-semibold">
                      {recipientName} / {shippingForm.phone || "Phone required"}
                    </div>
                  </div>
                  {openSection !== CONTACT ? (
                    <button
                      onClick={() => goTo(CONTACT, openSection)}
                      aria-label="Change contact information"
                      className="rounded-full bg-neutral-50 px-4 py-2 text-sm font-medium hover:bg-neutral-100 sm:ml-auto dark:bg-neutral-800 dark:hover:bg-neutral-700"
                      type="button"
                    >
                      Change
                    </button>
                  ) : null}
                </div>

                {/* Expanded Form */}
                <div
                  className={`border-t border-neutral-200 px-4 py-7 sm:px-6 dark:border-neutral-700 ${openSection !== CONTACT ? "hidden" : ""}`}
                >
                  <div className="space-y-6">
                    {/* Header with the account in use */}
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-lg font-semibold text-left">
                        Contact information
                      </h3>
                      <p className="text-sm text-neutral-900 dark:text-neutral-100 text-left">
                        Signed in as{" "}
                        <span className="font-medium break-all">{user?.email}</span>
                      </p>
                    </div>

                    {/* Fields */}
                    <form
                      noValidate
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (validateAndRevealShipping(CONTACT)) goTo(SHIPPING);
                      }}
                      className="space-y-6"
                    >
                      {/* Phone number */}
                      <div className="max-w-lg text-left">
                        <label
                          htmlFor="phone-number"
                          className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
                        >
                          Your phone number
                        </label>
                        <div className="mt-1.5">
                          <input
                            type="text"
                            name="phone"
                            id="phone-number"
                            placeholder="10-digit mobile number"
                            value={shippingForm.phone}
                            onChange={(e) =>
                              updateShippingField("phone", e.target.value)
                            }
                            inputMode="tel"
                            autoComplete="tel"
                            required
                            aria-invalid={Boolean(shippingErrors.phone)}
                            aria-describedby={
                              shippingErrors.phone ? "phone-error" : undefined
                            }
                            className="block w-full rounded-full border border-line-control bg-white px-4 py-2.5 text-sm text-neutral-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 hover:border-neutral-500 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-blue-500 dark:focus:ring-blue-500"
                          />
                          {shippingErrors.phone ? (
                            <p
                              id="phone-error"
                              className="mt-1.5 text-sm text-red-600 dark:text-red-400"
                            >
                              {shippingErrors.phone}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {/* Email address */}
                      <div className="max-w-lg text-left">
                        <label
                          htmlFor="email-address"
                          className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
                        >
                          Email address
                        </label>
                        <div className="mt-1.5">
                          <input
                            type="email"
                            name="email"
                            id="email-address"
                            value={shippingForm.email}
                            onChange={(e) =>
                              updateShippingField("email", e.target.value)
                            }
                            autoComplete="email"
                            aria-invalid={Boolean(shippingErrors.email)}
                            aria-describedby={
                              shippingErrors.email ? "email-error" : undefined
                            }
                            className="block w-full rounded-full border border-line-control bg-white px-4 py-2.5 text-sm text-neutral-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 hover:border-neutral-500 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-blue-500 dark:focus:ring-blue-500"
                          />
                          {shippingErrors.email ? (
                            <p
                              id="email-error"
                              className="mt-1.5 text-sm text-red-600 dark:text-red-400"
                            >
                              {shippingErrors.email}
                            </p>
                          ) : isOtherEmail ? (
                            <p className="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
                              Used for this payment. Order updates go to {user?.email}.
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {/* Checkbox */}
                      {openSection === CONTACT ? <NewsChoice /> : null}

                      {/* Buttons */}
                      <div className="flex flex-col gap-4 pt-6 text-left items-start sm:flex-row sm:gap-2.5 sm:items-center border-t border-neutral-100 dark:border-neutral-800">
                        <button
                          type="submit"
                          className="relative inline-flex items-center justify-center rounded-full bg-neutral-900 dark:bg-neutral-100 px-6 py-3 text-sm font-medium text-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors w-full sm:w-auto"
                        >
                          Next to shipping address
                        </button>
                        {isComplete(before.form, CONTACT) ? (
                          <button
                            type="button"
                            onClick={cancelEdit}
                            className="relative inline-flex items-center justify-center rounded-full border border-transparent bg-transparent px-[15px] py-[9px] sm:px-6 sm:py-3 text-sm font-medium text-neutral-900 dark:text-neutral-200 hover:text-neutral-600 sm:hover:bg-neutral-100 sm:dark:hover:bg-neutral-800 transition-colors"
                          >
                            Cancel
                          </button>
                        ) : null}
                      </div>
                    </form>
                  </div>
                </div>
              </div>

              {/* ── SHIPPING ADDRESS ── */}
              <div
                id={SHIPPING}
                tabIndex={-1}
                inert={isPaying}
                className="scroll-mt-24 rounded-xl border border-neutral-200 outline-none dark:border-neutral-700"
              >
                <div className="flex flex-col items-start gap-5 p-5 sm:flex-row sm:p-6">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    color="currentColor"
                    className="shrink-0 sm:mt-1.5"
                  >
                    <path
                      d="M18.7185 10.7151C18.5258 10.8979 18.2682 11 18.0001 11C17.732 11 17.4744 10.8979 17.2817 10.7151C15.5167 9.03169 13.1515 7.15111 14.305 4.42805C14.9206 2.94462 16.4257 2 18.0001 2C19.5745 2 21.0796 2.94462 21.6952 4.42805C22.8487 7.14767 20.4878 9.03749 18.7185 10.7151"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    ></path>
                    <path
                      d="M18 6H18.009"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                    ></path>
                    <circle
                      cx="5"
                      cy="19"
                      r="3"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.5"
                    ></circle>
                    <path
                      d="M11 7H9.5C7 7 6 8.34315 6 10C6 11.6569 7.567 13 9.5 13H12.5C14.433 13 16 14.3431 16 16C16 17.6569 14.6569 19 12.5 19H11"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.5"
                    ></path>
                  </svg>
                  {/* The buttons stay beside the address in one line, or go below it
                      when there is too little room for both. */}
                  <div className="flex w-full min-w-0 flex-col items-start gap-5 sm:flex-1 sm:flex-row sm:flex-wrap sm:pl-3">
                    <div className="min-w-0 wrap-anywhere sm:grow sm:basis-56">
                      <h3 className="flex items-center gap-3 text-neutral-700 dark:text-neutral-400">
                        <span className="tracking-tight uppercase">
                          Shipping address
                        </span>
                        {isShippingComplete ? (
                          <DoneTick
                            className={openSection === SHIPPING ? "block sm:hidden" : "block"}
                          />
                        ) : null}
                      </h3>
                      <div
                        className={`mt-1 text-sm font-semibold ${openSection === SHIPPING ? "block sm:hidden" : "block"}`}
                      >
                        {shippingSummary || "Shipping address required"}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                      <button
                        type="button"
                        onClick={() => setIsAddAddressModalOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 dark:border-neutral-600 bg-white dark:bg-neutral-800 px-3.5 py-1.5 text-xs sm:text-sm font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-700 transition-colors cursor-pointer shadow-xs"
                      >
                        <svg
                          className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400"
                          viewBox="0 0 20 20"
                          fill="currentColor"
                        >
                          <path d="M10.75 4.75a.75.75 0 00-1.5 0v4.5h-4.5a.75.75 0 000 1.5h4.5v4.5a.75.75 0 001.5 0v-4.5h4.5a.75.75 0 000-1.5h-4.5v-4.5z" />
                        </svg>
                        Add New Address
                      </button>
                      {openSection !== SHIPPING ? (
                        <button
                          onClick={() => goTo(SHIPPING, openSection)}
                          aria-label="Change shipping address"
                          className="rounded-full bg-neutral-50 px-4 py-2 text-sm font-medium hover:bg-neutral-100 dark:bg-neutral-800 dark:hover:bg-neutral-700 cursor-pointer"
                          type="button"
                        >
                          Change
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div
                  className={`border-t border-neutral-200 px-4 py-7 sm:px-6 dark:border-neutral-700 ${openSection !== SHIPPING ? "hidden" : ""}`}
                >
                  {/* Saved Addresses Section */}
                  {savedAddresses.length > 0 && (
                    <div className="mb-8 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 id="saved-addresses" className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                          <span>Saved addresses</span>
                          <span className="inline-flex items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 text-xs font-normal text-neutral-600 dark:text-neutral-400">
                            {savedAddresses.length}
                          </span>
                        </h4>
                      </div>

                      <div
                        role="radiogroup"
                        aria-labelledby="saved-addresses"
                        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                      >
                        {savedAddresses.map((saved) => {
                          const isSelected = addressId === saved.id;
                          // The chosen one shows what is typed below, before it is saved.
                          const addr = isSelected
                            ? { ...saved, ...toAddress(shippingForm) }
                            : saved;
                          return (
                            <label
                              key={addr.id}
                              className={`relative block cursor-pointer rounded-2xl p-4 border transition-all text-left wrap-anywhere has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue-500 ${
                                isSelected
                                  ? "border-neutral-900 bg-neutral-50/70 ring-1 ring-neutral-900 dark:border-white dark:bg-neutral-800/60 dark:ring-white"
                                  : "border-neutral-200 bg-white hover:border-neutral-300 dark:border-neutral-700 dark:bg-neutral-900 dark:hover:border-neutral-600"
                              }`}
                            >
                              <input
                                type="radio"
                                name="savedAddress"
                                checked={isSelected}
                                onChange={() => applyAddress(saved)}
                                className="sr-only"
                              />
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-all ${
                                      isSelected
                                        ? "border-[5px] border-neutral-900 dark:border-white"
                                        : "border-neutral-300 dark:border-neutral-600"
                                    }`}
                                  />
                                  <span className="text-sm font-semibold text-neutral-900 dark:text-white line-clamp-1">
                                    {addr.fullName}
                                  </span>
                                </div>
                                {addr.isDefault && (
                                  <span className="rounded-full bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:text-neutral-300 shrink-0">
                                    Default
                                  </span>
                                )}
                              </div>

                              <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-400">
                                {addr.line1}
                                {addr.line2 ? `, ${addr.line2}` : ""}, {addr.city},{" "}
                                {addr.state} - {addr.postalCode}
                              </p>

                              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 font-medium">
                                Phone: {addr.phone}
                              </p>
                            </label>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => setIsEditingAddress(!isEditingAddress)}
                        aria-expanded={isEditingAddress}
                        aria-controls="address-fields"
                        className="flex w-full cursor-pointer items-center gap-3 pt-3 pb-1 text-fg-tertiary hover:text-neutral-900 dark:hover:text-neutral-100"
                      >
                        <span className="text-xs uppercase tracking-wider font-medium">
                          Edit this address
                        </span>
                        <span className="flex-1 h-px bg-neutral-200 dark:bg-neutral-700" />
                        <svg
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          aria-hidden="true"
                          className={`size-5 shrink-0 transition-transform ${isEditingAddress ? "rotate-180" : ""}`}
                        >
                          <path
                            fillRule="evenodd"
                            d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </button>
                    </div>
                  )}

                  <form
                    noValidate
                    onSubmit={(e) => {
                      e.preventDefault();
                      continueToPayment();
                    }}
                    className="grid grid-cols-1 gap-y-6 sm:grid-cols-12 sm:gap-x-4"
                  >
                    {/* A saved address is chosen above; its fields open on request */}
                    <div
                      id="address-fields"
                      className={isEditingAddress || savedAddresses.length === 0 ? "contents" : "hidden"}
                    >
                      {/* First name */}
                      <div className="sm:col-span-6">
                        <label
                          htmlFor="first-name"
                          className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 text-left"
                        >
                          First name
                        </label>
                        <div className="mt-1.5">
                          <input
                            type="text"
                            name="firstName"
                            id="first-name"
                            value={shippingForm.firstName}
                            onChange={(e) =>
                              updateShippingField("firstName", e.target.value)
                            }
                            autoComplete="given-name"
                            required
                            aria-invalid={Boolean(shippingErrors.firstName)}
                            aria-describedby={
                              shippingErrors.firstName
                                ? "first-name-error"
                                : undefined
                            }
                            className="block w-full rounded-full border border-line-control bg-white px-4 py-2.5 text-sm text-neutral-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 hover:border-neutral-500 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-blue-500 dark:focus:ring-blue-500"
                          />
                          {shippingErrors.firstName ? (
                            <p
                              id="first-name-error"
                              className="mt-1.5 text-sm text-red-600 dark:text-red-400"
                            >
                              {shippingErrors.firstName}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {/* Last name */}
                      <div className="sm:col-span-6">
                        <label
                          htmlFor="last-name"
                          className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 text-left"
                        >
                          Last name
                        </label>
                        <div className="mt-1.5">
                          <input
                            type="text"
                            name="lastName"
                            id="last-name"
                            value={shippingForm.lastName}
                            onChange={(e) =>
                              updateShippingField("lastName", e.target.value)
                            }
                            autoComplete="family-name"
                            className="block w-full rounded-full border border-line-control bg-white px-4 py-2.5 text-sm text-neutral-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 hover:border-neutral-500 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-blue-500 dark:focus:ring-blue-500"
                          />
                        </div>
                      </div>

                      {/* Address */}
                      <div className="sm:col-span-8">
                        <label
                          htmlFor="address"
                          className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 text-left"
                        >
                          Address
                        </label>
                        <div className="mt-1.5">
                          <input
                            type="text"
                            name="address"
                            id="address"
                            value={shippingForm.address}
                            onChange={(e) =>
                              updateShippingField("address", e.target.value)
                            }
                            autoComplete="address-line1"
                            required
                            aria-invalid={Boolean(shippingErrors.address)}
                            aria-describedby={
                              shippingErrors.address ? "address-error" : undefined
                            }
                            className="block w-full rounded-full border border-line-control bg-white px-4 py-2.5 text-sm text-neutral-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 hover:border-neutral-500 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-blue-500 dark:focus:ring-blue-500"
                          />
                          {shippingErrors.address ? (
                            <p
                              id="address-error"
                              className="mt-1.5 text-sm text-red-600 dark:text-red-400"
                            >
                              {shippingErrors.address}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {/* Apt, Suite (optional) */}
                      <div className="sm:col-span-4">
                        <label
                          htmlFor="apt-suite"
                          className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 text-left"
                        >
                          Apt, Suite (optional)
                        </label>
                        <div className="mt-1.5">
                          <input
                            type="text"
                            name="aptSuite"
                            id="apt-suite"
                            value={shippingForm.aptSuite}
                            onChange={(e) =>
                              updateShippingField("aptSuite", e.target.value)
                            }
                            autoComplete="address-line2"
                            className="block w-full rounded-full border border-line-control bg-white px-4 py-2.5 text-sm text-neutral-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 hover:border-neutral-500 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-blue-500 dark:focus:ring-blue-500"
                          />
                        </div>
                      </div>

                      {/* City */}
                      <div className="sm:col-span-6">
                        <label
                          htmlFor="city"
                          className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 text-left"
                        >
                          City
                        </label>
                        <div className="mt-1.5">
                          <input
                            type="text"
                            name="city"
                            id="city"
                            value={shippingForm.city}
                            onChange={(e) =>
                              updateShippingField("city", e.target.value)
                            }
                            autoComplete="address-level2"
                            required
                            aria-invalid={Boolean(shippingErrors.city)}
                            aria-describedby={
                              shippingErrors.city ? "city-error" : undefined
                            }
                            className="block w-full rounded-full border border-line-control bg-white px-4 py-2.5 text-sm text-neutral-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 hover:border-neutral-500 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-blue-500 dark:focus:ring-blue-500"
                          />
                          {shippingErrors.city ? (
                            <p
                              id="city-error"
                              className="mt-1.5 text-sm text-red-600 dark:text-red-400"
                            >
                              {shippingErrors.city}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {/* Country */}
                      <div className="sm:col-span-6">
                        <label
                          htmlFor="country"
                          className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 text-left"
                        >
                          Country
                        </label>
                        <div className="mt-1.5 relative">
                          <select
                            id="country"
                            name="country"
                            value={shippingForm.country}
                            onChange={(e) =>
                              updateShippingField("country", e.target.value)
                            }
                            className="block w-full rounded-full border border-line-control bg-white px-4 py-2.5 text-sm text-neutral-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 hover:border-neutral-500 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-blue-500 dark:focus:ring-blue-500 appearance-none pr-10"
                          >
                            <option value="IN">India</option>
                          </select>
                          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              fill="none"
                              viewBox="0 0 24 24"
                              strokeWidth="1.5"
                              stroke="currentColor"
                              className="sm:hidden h-5 w-5 text-fg-tertiary"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M8.25 15 12 18.75 15.75 15m-7.5-6L12 5.25 15.75 9"
                              />
                            </svg>
                            <svg
                              className="hidden sm:block h-5 w-5 text-fg-tertiary"
                              viewBox="0 0 20 20"
                              fill="currentColor"
                              aria-hidden="true"
                            >
                              <path
                                fillRule="evenodd"
                                d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z"
                                clipRule="evenodd"
                              />
                            </svg>
                          </div>
                        </div>
                      </div>

                      {/* State/Province */}
                      <div className="sm:col-span-6">
                        <label
                          htmlFor="state"
                          className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 text-left"
                        >
                          State/Province
                        </label>
                        <div className="mt-1.5">
                          <input
                            type="text"
                            name="stateProvince"
                            id="state"
                            value={shippingForm.stateProvince}
                            onChange={(e) =>
                              updateShippingField("stateProvince", e.target.value)
                            }
                            autoComplete="address-level1"
                            required
                            aria-invalid={Boolean(shippingErrors.stateProvince)}
                            aria-describedby={
                              shippingErrors.stateProvince
                                ? "state-error"
                                : undefined
                            }
                            className="block w-full rounded-full border border-line-control bg-white px-4 py-2.5 text-sm text-neutral-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 hover:border-neutral-500 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-blue-500 dark:focus:ring-blue-500"
                          />
                          {shippingErrors.stateProvince ? (
                            <p
                              id="state-error"
                              className="mt-1.5 text-sm text-red-600 dark:text-red-400"
                            >
                              {shippingErrors.stateProvince}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {/* Postal code */}
                      <div className="sm:col-span-6">
                        <label
                          htmlFor="postal-code"
                          className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 text-left"
                        >
                          Postal code
                        </label>
                        <div className="mt-1.5">
                          <input
                            type="text"
                            name="postalCode"
                            id="postal-code"
                            value={shippingForm.postalCode}
                            onChange={(e) =>
                              updateShippingField("postalCode", e.target.value)
                            }
                            inputMode="numeric"
                            autoComplete="postal-code"
                            maxLength={6}
                            required
                            aria-invalid={Boolean(shippingErrors.postalCode)}
                            aria-describedby={
                              shippingErrors.postalCode
                                ? "postal-code-error"
                                : undefined
                            }
                            className="block w-full rounded-full border border-line-control bg-white px-4 py-2.5 text-sm text-neutral-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 hover:border-neutral-500 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-blue-500 dark:focus:ring-blue-500"
                          />
                          {shippingErrors.postalCode ? (
                            <p
                              id="postal-code-error"
                              className="mt-1.5 text-sm text-red-600 dark:text-red-400"
                            >
                              {shippingErrors.postalCode}
                            </p>
                          ) : null}
                        </div>
                      </div>

                    </div>

                    {/* Address type & Buttons Wrapper */}
                    <div className="sm:col-span-12 text-left">
                      {/* Address type */}
                      <div className="max-w-lg mb-8 text-left">
                        <span
                          id="address-type"
                          className="block text-sm font-medium text-neutral-800 dark:text-neutral-200 text-left"
                        >
                          Address type
                        </span>
                        <div
                          role="radiogroup"
                          aria-labelledby="address-type"
                          className="mt-3 flex flex-col gap-4 sm:flex-row sm:gap-8"
                        >
                          <label className="flex items-center cursor-pointer select-none">
                            <input
                              type="radio"
                              name="addressType"
                              value="Home"
                              checked={shippingForm.addressType === "Home"}
                              onChange={() =>
                                updateShippingField("addressType", "Home")
                              }
                              className="peer sr-only"
                            />
                            <span
                              className={`flex h-6 w-6 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-500 shrink-0 items-center justify-center rounded-full bg-white dark:bg-neutral-950 transition-all ${shippingForm.addressType === "Home" ? "border-[6px] border-neutral-900 dark:border-neutral-100" : "border-2 border-neutral-300 dark:border-neutral-600"}`}
                            />
                            <span className="ml-3 text-sm font-medium text-neutral-900 dark:text-neutral-100">
                              Home{" "}
                              <span className="text-neutral-500 dark:text-neutral-400 font-normal">
                                (All Day Delivery)
                              </span>
                            </span>
                          </label>

                          <label className="flex items-center cursor-pointer select-none">
                            <input
                              type="radio"
                              name="addressType"
                              value="Office"
                              checked={shippingForm.addressType === "Office"}
                              onChange={() =>
                                updateShippingField("addressType", "Office")
                              }
                              className="peer sr-only"
                            />
                            <span
                              className={`flex h-6 w-6 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-500 shrink-0 items-center justify-center rounded-full bg-white dark:bg-neutral-950 transition-all ${shippingForm.addressType === "Office" ? "border-[6px] border-neutral-900 dark:border-neutral-100" : "border-2 border-neutral-300 dark:border-neutral-600"}`}
                            />
                            <span className="ml-3 text-sm font-medium text-neutral-900 dark:text-neutral-100">
                              Office{" "}
                              <span className="text-neutral-500 dark:text-neutral-400 font-normal">
                                (Delivery 9 AM - 5 PM)
                              </span>
                            </span>
                          </label>
                        </div>
                      </div>

                      {addressError ? <CheckoutAlert>{addressError}</CheckoutAlert> : null}

                      {/* Action Buttons */}
                      <div className="flex flex-col gap-4 pt-6 text-left items-start sm:flex-row sm:gap-2.5 sm:items-center">
                        <button
                          type="submit"
                          disabled={isSavingAddress}
                          className="relative inline-flex items-center justify-center rounded-full bg-neutral-900 dark:bg-neutral-100 px-6 py-3 text-sm font-medium text-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors w-full sm:w-auto disabled:cursor-wait disabled:opacity-60"
                        >
                          {isSavingAddress ? "Saving address…" : "Next to payment method"}
                        </button>
                        {isComplete(before.form, SHIPPING) ? (
                          <button
                            type="button"
                            onClick={cancelEdit}
                            disabled={isSavingAddress}
                            className="relative inline-flex items-center justify-center rounded-full border border-transparent bg-transparent px-[15px] py-[9px] sm:px-6 sm:py-3 text-sm font-medium text-neutral-900 dark:text-neutral-200 hover:text-neutral-600 sm:hover:bg-neutral-100 sm:dark:hover:bg-neutral-800 transition-colors"
                          >
                            Cancel
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </form>
                </div>
              </div>

              {/* ── PAYMENT METHOD (RAZORPAY) ── */}
              <div
                id={PAYMENT}
                tabIndex={-1}
                className="scroll-mt-24 rounded-xl border border-neutral-200 outline-none dark:border-neutral-700"
              >
                <div className="flex flex-col items-start gap-5 p-5 sm:flex-row sm:p-6">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    color="currentColor"
                    className="sm:mt-1.5"
                  >
                    <path
                      d="M3.3457 16.1976L16.1747 3.36866M18.6316 11.0556L14.5549 15.1099L13.5762 16.0886"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeWidth="1.5"
                    ></path>
                    <path
                      d="M3.17467 16.1411C1.60844 14.5749 1.60844 12.0355 3.17467 10.4693L10.4693 3.17467C12.0355 1.60844 14.5749 1.60844 16.1411 3.17467L20.8253 7.85891C22.3916 9.42514 22.3916 11.9645 20.8253 13.5307L13.5307 20.8253C11.9645 22.3916 9.42514 22.3916 7.85891 20.8253L3.17467 16.1411Z"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    ></path>
                    <path
                      d="M4 22H20"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeWidth="1.5"
                    ></path>
                  </svg>
                  <div className="sm:pl-3">
                    <h3 className="flex items-center gap-3 text-neutral-700 dark:text-neutral-400">
                      <span className="tracking-tight uppercase">
                        Payment method
                      </span>
                      {isContactComplete && isShippingComplete ? <DoneTick /> : null}
                    </h3>
                    <div className="mt-1 text-sm font-semibold">
                      Razorpay Secure Checkout
                    </div>
                  </div>
                  {openSection !== PAYMENT ? (
                    <button
                      onClick={() => goTo(PAYMENT)}
                      aria-label="Change payment method"
                      className="rounded-full bg-neutral-50 px-4 py-2 text-sm font-medium hover:bg-neutral-100 sm:ml-auto dark:bg-neutral-800 dark:hover:bg-neutral-700"
                      type="button"
                    >
                      Change
                    </button>
                  ) : null}
                </div>

                {/* Razorpay Payment Section */}
                <div
                  className={`border-t border-neutral-200 px-4 py-7 sm:px-6 dark:border-neutral-700 ${openSection !== PAYMENT ? "hidden" : ""}`}
                >
                  <div className="space-y-6">
                    {/* Razorpay Logo & Branding */}
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-3">
                        <svg
                          width="32"
                          height="32"
                          viewBox="0 0 56 56"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <rect width="56" height="56" rx="12" fill="#072654" />
                          <path
                            d="M33.37 16L23.5 40H27.12L30.04 32.59L36.98 16H33.37Z"
                            fill="#3395FF"
                          />
                          <path
                            d="M19.02 40H22.64L28.89 23.41L25.83 22L19.02 40Z"
                            fill="white"
                          />
                        </svg>
                        <div>
                          <h4 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                            Razorpay
                          </h4>
                          <p className="text-xs text-neutral-500 dark:text-neutral-400">
                            Secure Payment Gateway
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Info Card */}
                    <div className="rounded-xl bg-gradient-to-br from-[#072654]/[0.04] to-[#3395FF]/[0.06] dark:from-[#072654]/30 dark:to-[#3395FF]/10 border border-[#3395FF]/10 dark:border-[#3395FF]/20 p-5">
                      <p className="text-sm text-neutral-700 dark:text-neutral-300 text-left leading-relaxed">
                        You will be securely redirected to Razorpay's payment
                        page to complete your purchase. All payment information
                        is handled by Razorpay — we never store your card or
                        bank details.
                      </p>
                    </div>

                    {/* Supported Payment Methods */}
                    <div className="text-left">
                      <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-4">
                        Accepted payment methods
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {/* The "!": index.css sets these light colours outside
                            Tailwind's layers, where they win over a dark one. */}
                        {/* UPI */}
                        <div className="flex items-center gap-3 rounded-xl border border-neutral-200 dark:border-neutral-700 p-3.5 bg-white dark:bg-neutral-800/50 transition-colors hover:border-[#3395FF]/30">
                          <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-green-50 dark:bg-green-900/20!">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              width="20"
                              height="20"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              className="text-green-600 dark:text-green-400"
                            >
                              <path
                                d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M8 12L11 15L16 9"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </div>
                          <div>
                            <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                              UPI
                            </p>
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              GPay, PhonePe
                            </p>
                          </div>
                        </div>

                        {/* Cards */}
                        <div className="flex items-center gap-3 rounded-xl border border-neutral-200 dark:border-neutral-700 p-3.5 bg-white dark:bg-neutral-800/50 transition-colors hover:border-[#3395FF]/30">
                          <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-900/20">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              width="20"
                              height="20"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              className="text-blue-600 dark:text-blue-400"
                            >
                              <rect
                                x="2"
                                y="5"
                                width="20"
                                height="14"
                                rx="3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M2 10H22"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M6 15H10"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </div>
                          <div>
                            <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                              Cards
                            </p>
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              Visa, Mastercard
                            </p>
                          </div>
                        </div>

                        {/* Net Banking */}
                        <div className="flex items-center gap-3 rounded-xl border border-neutral-200 dark:border-neutral-700 p-3.5 bg-white dark:bg-neutral-800/50 transition-colors hover:border-[#3395FF]/30">
                          <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-purple-50 dark:bg-purple-900/20!">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              width="20"
                              height="20"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              className="text-purple-600 dark:text-purple-400"
                            >
                              <path
                                d="M3 21H21"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M3 10H21"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M5 6L12 3L19 6"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M4 10V21"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M20 10V21"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M8 14V17"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M12 14V17"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M16 14V17"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </div>
                          <div>
                            <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                              Net Banking
                            </p>
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              All major banks
                            </p>
                          </div>
                        </div>

                        {/* Wallets */}
                        <div className="flex items-center gap-3 rounded-xl border border-neutral-200 dark:border-neutral-700 p-3.5 bg-white dark:bg-neutral-800/50 transition-colors hover:border-[#3395FF]/30">
                          <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-900/20!">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              width="20"
                              height="20"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              className="text-amber-600 dark:text-amber-400"
                            >
                              <path
                                d="M19 7H5C3.89543 7 3 7.89543 3 9V18C3 19.1046 3.89543 20 5 20H19C20.1046 20 21 19.1046 21 18V9C21 7.89543 20.1046 7 19 7Z"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M21 11H17C15.8954 11 15 11.8954 15 13C15 14.1046 15.8954 15 17 15H21"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M17 7V5C17 3.89543 16.1046 3 15 3H7C5.89543 3 5 3.89543 5 5V7"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </div>
                          <div>
                            <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                              Wallets
                            </p>
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              Paytm, Amazon
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Security Badge */}
                    <div className="flex items-center gap-2.5 text-left">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        className="text-green-600 dark:text-green-400 shrink-0"
                      >
                        <path
                          d="M12 22C12 22 20 18 20 12V5L12 2L4 5V12C4 18 12 22 12 22Z"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M9 12L11 14L15 10"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        Protected by Razorpay's{" "}
                        <span className="font-medium text-neutral-700 dark:text-neutral-300">
                          256-bit SSL encryption
                        </span>{" "}
                        &amp; PCI DSS Level 1 compliance
                      </p>
                    </div>
                  </div>

                  {shownPaymentError && payPlace === "card" ? (
                    <CheckoutAlert>{shownPaymentError}</CheckoutAlert>
                  ) : null}

                  {/* Action Buttons for Payment Method */}
                  <div className="flex flex-col gap-4 pt-6 text-left items-start sm:flex-row sm:gap-2.5 sm:items-center sm:border-t border-neutral-200 dark:border-neutral-700 mt-8">
                    <button
                      type="button"
                      onClick={() => runPayment("card")}
                      disabled={paymentDisabled}
                      aria-busy={paymentDisabled}
                      className="relative inline-flex items-center justify-center gap-2.5 rounded-full px-6 py-3 text-sm font-medium text-white transition-all w-full sm:w-auto hover:opacity-90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                      style={{
                        background:
                          "linear-gradient(135deg, #072654 0%, #1a3f7a 50%, #3395FF 100%)",
                      }}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        className="shrink-0"
                      >
                        <path
                          d="M12 22C12 22 20 18 20 12V5L12 2L4 5V12C4 18 12 22 12 22Z"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      {payButtonLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => goTo(SHIPPING, PAYMENT)}
                      disabled={isPaying}
                      className="relative inline-flex items-center justify-center rounded-full border border-transparent bg-transparent px-[15px] py-[9px] sm:px-6 sm:py-3 text-sm font-medium text-neutral-900 dark:text-neutral-200 hover:text-neutral-600 sm:hover:bg-neutral-100 sm:dark:hover:bg-neutral-800 transition-colors disabled:opacity-60"
                    >
                      Back to shipping address
                    </button>
                  </div>
                  {(paymentSlow && payPlace === "card") || showCheckStatus ? (
                    <p role="status" aria-live="polite" className="mt-3 text-sm text-neutral-500 dark:text-neutral-400">
                      {paymentSlow
                        ? "Payment is taking longer than usual… Please don't close this page."
                        : "A payment for this order hasn't been confirmed yet. Check its status before paying again."}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          {/* Divider */}
          <div className="my-10 shrink-0 border-t border-neutral-200 lg:mx-10 lg:my-0 lg:border-t-0 lg:border-l xl:mx-16 dark:border-neutral-700"></div>

          {/* Right: Order Summary */}
          <div className="@container/summary min-w-0 w-full lg:w-[36%]">
            <div ref={stickWithEndInView} className="sticky top-28">
              <h3
                className="text-lg font-semibold text-[#111827] dark:text-neutral-100"
                style={{
                  fontFamily: 'Poppins, "Poppins Fallback", sans-serif',
                  fontSize: "18px",
                  margin: 0,
                }}
              >
                Order summary
              </h3>

              {/* Product list */}
              <div
                inert={isPaying}
                className="mt-7 sm:divide-y divide-neutral-200/70 dark:divide-neutral-700/80"
              >
                {items.map((item) => (
                  <div
                    key={item.id}
                    id={`bag-line-${item.id}`}
                    className="relative flex py-6 @md/summary:py-10 xl:py-12 first:pt-0 last:pb-0"
                  >
                    {/* Product Image */}
                    <div className="relative h-36 w-24 shrink-0 overflow-hidden rounded-xl bg-neutral-100 dark:bg-neutral-800 @md/summary:w-32">
                      <Thumb src={item.image} alt={item.name} />
                      <Link
                        to={`/products/${item.slug}`}
                        className="absolute inset-0"
                        aria-hidden="true"
                        tabIndex={-1}
                      />
                    </div>

                    {/* Product Details & Actions */}
                    <div className="ml-3 flex min-w-0 flex-1 flex-col @md/summary:ml-6 text-left">
                      {/* Top section: Info + Price */}
                      <div>
                        <div className="flex justify-between">
                          <div className="min-w-0 flex-[1.5] break-words">
                            <h3 className="text-base font-semibold">
                              <Link to={`/products/${item.slug}`}>
                                {item.name}
                              </Link>
                            </h3>
                            <div className="mt-1.5 flex text-sm text-neutral-600 dark:text-neutral-300 @md/summary:mt-2.5 flex-row flex-wrap @md/summary:items-center gap-x-4 @md/summary:gap-x-0">
                              {/* Color */}
                              <div className="flex items-center gap-x-2">
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  width="16"
                                  height="16"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  className="text-neutral-500 dark:text-neutral-400"
                                >
                                  <path d="M19 12.1294L12.9388 18.207C11.1557 19.9949 10.2641 20.8889 9.16993 20.9877C8.98904 21.0041 8.80705 21.0041 8.62616 20.9877C7.53195 20.8889 6.64039 19.9949 4.85726 18.207L2.83687 16.1811C1.72104 15.0622 1.72104 13.2482 2.83687 12.1294M19 12.1294H2.83687M10.9184 4.02587L2.83687 12.1294M10.9184 4.02587L8.89805 2M10.9184 4.02587L19 12.1294" />
                                  <path d="M22 20C22 21.1046 21.1046 22 20 22C18.8954 22 18 21.1046 18 20C18 18.8954 20 17 20 17C20 17 22 18.8954 22 20Z" />
                                </svg>
                                <span>{item.color}</span>
                              </div>
                              {/* Separator */}
                              <span className="hidden @md/summary:block mx-4 h-4 border-l border-neutral-200 dark:border-neutral-700"></span>
                              {/* Size */}
                              <div className="flex items-center gap-x-2">
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  width="16"
                                  height="16"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  className="text-neutral-500 dark:text-neutral-400"
                                >
                                  <path d="M4.00781 4.99913C4.59743 4.39256 6.16671 2.80849 7.00666 2.80849C7.84661 2.80849 9.41589 4.39256 10.0055 4.99913M7.00666 2.84907V21.9995" />
                                  <path d="M19.0023 13.995C19.6088 14.5846 22.0011 16.1538 22.0011 16.9937C22.0011 17.8336 19.6088 19.4028 19.0023 19.9923M21.1906 16.9939H1.99805" />
                                </svg>
                                <span>{item.size}</span>
                              </div>
                            </div>
                            {stockNote(item) ? (
                              <p className="mt-2 text-xs text-danger">{stockNote(item)}</p>
                            ) : null}

                            {/* Mobile: Quantity dropdown + Price badge */}
                            <div className="mt-3 flex w-full items-center justify-between @md/summary:hidden">
                              <QuantitySelect item={item} onChange={setQuantity} />
                              <PriceTag size="xs" align="end" price={item.price} originalPrice={item.compareAtPrice} />
                            </div>
                          </div>

                          {/* Desktop Price Badge */}
                          <div className="hidden flex-1 justify-end @md/summary:flex">
                            <div className="mt-0.5">
                              <PriceTag size="xs" align="end" price={item.price} originalPrice={item.compareAtPrice} />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Bottom section: Quantity + Remove */}
                      <div className="mt-auto flex items-end justify-between pt-2 @md/summary:pt-4 text-sm">
                        {/* Quantity Controls - Desktop */}
                        <div className="hidden text-center @md/summary:block">
                          <div className="flex items-center justify-between gap-x-5 w-full">
                            <div className="flex items-center justify-between @md/summary:w-28">
                              <button
                                className="flex size-8 items-center justify-center rounded-full border border-neutral-400 bg-white hover:border-neutral-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-default disabled:opacity-50 disabled:hover:border-neutral-400 dark:border-neutral-500 dark:bg-neutral-900 dark:hover:border-neutral-400 dark:disabled:hover:border-neutral-500"
                                type="button"
                                disabled={item.quantity <= 1}
                                onClick={() => updateQuantity(item.id, -1)}
                                aria-label={`Decrease the quantity of ${item.name}`}
                              >
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                  aria-hidden="true"
                                  className="w-4 h-4"
                                >
                                  <path
                                    fillRule="evenodd"
                                    d="M4.25 12a.75.75 0 0 1 .75-.75h14a.75.75 0 0 1 0 1.5H5a.75.75 0 0 1-.75-.75Z"
                                    clipRule="evenodd"
                                  />
                                </svg>
                              </button>
                              <span className="block flex-1 text-center leading-none select-none">
                                {item.quantity}
                              </span>
                              <button
                                className="flex size-8 items-center justify-center rounded-full border border-neutral-400 bg-white hover:border-neutral-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-default disabled:opacity-50 disabled:hover:border-neutral-400 dark:border-neutral-500 dark:bg-neutral-900 dark:hover:border-neutral-400 dark:disabled:hover:border-neutral-500"
                                type="button"
                                disabled={item.unavailable || (item.stock > 0 && item.quantity >= item.stock)}
                                onClick={() => updateQuantity(item.id, 1)}
                                aria-label={`Increase the quantity of ${item.name}`}
                              >
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                  aria-hidden="true"
                                  className="w-4 h-4"
                                >
                                  <path
                                    fillRule="evenodd"
                                    d="M12 3.75a.75.75 0 0 1 .75.75v6.75h6.75a.75.75 0 0 1 0 1.5h-6.75v6.75a.75.75 0 0 1-1.5 0v-6.75H4.5a.75.75 0 0 1 0-1.5h6.75V4.5a.75.75 0 0 1 .75-.75Z"
                                    clipRule="evenodd"
                                  />
                                </svg>
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Remove link */}
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          aria-label={`Remove ${item.name}`}
                          className="relative z-10 mt-3 flex items-center text-sm font-medium text-sky-600 hover:text-sky-500"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Discount code */}
              <form
                noValidate
                inert={isPaying || isUnconfirmed}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!discount.code) discount.apply();
                }}
                className="mt-8"
              >
                <label
                  htmlFor="discount-code"
                  className="text-sm font-medium text-neutral-900 dark:text-neutral-300 text-left block"
                >
                  Discount code
                </label>
                <div className="mt-1.5 flex gap-3">
                  <input
                    type="text"
                    id="discount-code"
                    placeholder="Discount code"
                    value={discount.input}
                    onChange={(event) => discount.change(event.target.value)}
                    readOnly={Boolean(discount.code)}
                    autoComplete="off"
                    autoCapitalize="characters"
                    maxLength={50}
                    aria-invalid={Boolean(discount.error)}
                    aria-describedby="discount-message"
                    className="relative block w-full appearance-none rounded-full px-4 py-2.5 text-sm text-neutral-900 dark:text-neutral-100 border border-line-control bg-white shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 hover:border-neutral-500 dark:bg-neutral-900 placeholder:text-zinc-500 sm:text-sm/6 dark:focus:border-blue-500 dark:focus:ring-blue-500"
                  />
                  {discount.code ? (
                    <button
                      key="remove"
                      type="button"
                      onClick={() => {
                        discount.remove();
                        revealField("discount-code");
                      }}
                      className="flex w-24 items-center justify-center rounded-full border border-neutral-200/80 bg-neutral-50 py-2.5 text-sm font-medium text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors shrink-0"
                    >
                      Remove
                    </button>
                  ) : (
                    <button
                      key="apply"
                      type="submit"
                      disabled={discount.isChecking}
                      className="flex w-24 items-center justify-center rounded-full border border-neutral-200/80 bg-neutral-50 py-2.5 text-sm font-medium text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors shrink-0 disabled:cursor-wait disabled:opacity-60"
                    >
                      {discount.isChecking ? "Checking…" : "Apply"}
                    </button>
                  )}
                </div>
                <div id="discount-message" role="status" className="text-left text-sm">
                  {discount.error ? (
                    <p className="mt-1.5 text-red-600 dark:text-red-400">{discount.error}</p>
                  ) : discount.code ? (
                    <p className="mt-1.5 text-green-700 dark:text-green-400">
                      {discount.quote
                        ? `Code applied. You save ${formatInr(amounts.discount)}.`
                        : "We’ll check this code when you pay."}
                    </p>
                  ) : discount.note ? (
                    <p className="mt-1.5 text-neutral-500 dark:text-neutral-400">{discount.note}</p>
                  ) : null}
                </div>
              </form>

              {/* Totals. Paler while the discount is worked out again for a changed bag. */}
              <div
                aria-busy={discount.isOutOfDate}
                className={`mt-4 transition-opacity ${discount.isOutOfDate ? "opacity-60" : ""}`}
              >
                {delivery ? (
                  <div className="flex justify-between gap-4 py-2.5 items-center">
                    <span className="text-sm text-neutral-500 dark:text-neutral-400">
                      Expected delivery
                    </span>
                    <span className="text-right text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                      {formatDeliveryDates(delivery)}
                    </span>
                  </div>
                ) : null}
                <PriceDetails amounts={amounts} onShowShipping={openShippingModal} />

                {shownPaymentError && payPlace === "summary" ? (
                  <CheckoutAlert>{shownPaymentError}</CheckoutAlert>
                ) : null}

                <button
                  type="button"
                  onClick={() => runPayment("summary")}
                  disabled={paymentDisabled}
                  aria-busy={paymentDisabled}
                  className="mt-8 w-full rounded-full py-4 text-white transition-all hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 flex items-center justify-center gap-2.5"
                  style={{
                    background:
                      "linear-gradient(135deg, #072654 0%, #1a3f7a 50%, #3395FF 100%)",
                    fontFamily: "Poppins, sans-serif",
                    fontSize: "14px",
                    fontWeight: 600,
                  }}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="shrink-0"
                  >
                    <path
                      d="M12 22C12 22 20 18 20 12V5L12 2L4 5V12C4 18 12 22 12 22Z"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  {payButtonLabel}
                </button>

                {(paymentSlow && payPlace === "summary") || showCheckStatus ? (
                  <p role="status" aria-live="polite" className="mt-3 text-center text-sm text-neutral-500 dark:text-neutral-400">
                    {paymentSlow
                      ? "Payment is taking longer than usual… Please don't close this page."
                      : "A payment for this order hasn't been confirmed yet. Check its status before paying again."}
                  </p>
                ) : null}

                <div className="mt-5 flex items-center justify-center text-sm text-neutral-500 dark:text-neutral-400">
                  <p
                    className="relative block pl-5 text-center"
                    style={{
                      fontFamily: "Poppins, sans-serif",
                      fontSize: "14px",
                    }}
                  >
                    <button
                      type="button"
                      onClick={openShippingModal}
                      className="absolute top-0.5 -left-1 text-fg-tertiary hover:text-neutral-600 dark:hover:text-neutral-200 transition-colors cursor-pointer bg-transparent border-0 p-0"
                      title="Click to view taxes and shipping details"
                      aria-label="View shipping and taxes information"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z"
                        />
                      </svg>
                    </button>
                    Learn more about{" "}
                    <button
                      type="button"
                      onClick={openTaxesModal}
                      className="font-medium text-neutral-900 underline dark:text-neutral-200 hover:text-neutral-700 dark:hover:text-white transition-colors cursor-pointer bg-transparent border-0 p-0 inline"
                      style={{ textUnderlineOffset: "2px" }}
                    >
                      Taxes
                    </button>{" "}
                    and{" "}
                    <button
                      type="button"
                      onClick={openShippingModal}
                      className="font-medium text-neutral-900 underline dark:text-neutral-200 hover:text-neutral-700 dark:hover:text-white transition-colors cursor-pointer bg-transparent border-0 p-0 inline"
                      style={{ textUnderlineOffset: "2px" }}
                    >
                      Shipping
                    </button>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
        )}
      </main>

      <AddAddressModal
        isOpen={isAddAddressModalOpen}
        onClose={() => setIsAddAddressModalOpen(false)}
        onSuccess={handleAddressCreated}
        defaultValues={{
          fullName:
            `${shippingForm.firstName} ${shippingForm.lastName}`.trim() ||
            user?.fullName ||
            "",
          phone: shippingForm.phone,
          country: "IN",
        }}
      />

      {/* Taxes and Shipping Information Modal */}
      <TaxesShippingModal
        isOpen={isTaxShippingModalOpen}
        onClose={() => setIsTaxShippingModalOpen(false)}
        initialTab={taxShippingModalTab}
        amounts={amounts}
      />

      <Footer />
    </div>
  );
}
