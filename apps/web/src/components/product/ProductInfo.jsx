import { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { useCart } from "../../hooks/useCart";
import { showAddedToCartToast } from "../cart/cartToast";
import DrawnCheck from "../common/DrawnCheck";
import useBriefly from "../../hooks/useBriefly";
import ProductVariants from "./ProductVariants";
import QuantitySelector from "./QuantitySelector";
import ProductAccordion from "./ProductAccordion";
import PolicyCards from "./PolicyCards";
import { PriceBlock, RatingChip, StockStatus } from "./PriceAndRating";
import { defaultColorName } from "../../utils/productAdapter";
import { priceSourceVariant } from "../../utils/pricing";
import offerApi from "../../services/offerApi";

function Breadcrumb({ productName, category, categorySlug }) {
  return (
    <nav
      aria-label="Breadcrumb"
      className="text-[length:var(--type-sm)] font-medium text-neutral-900 sm:text-[length:var(--type-base)]/6 dark:text-neutral-300"
    >
      <ol role="list" className="flex flex-wrap items-center gap-3.5">
        <li>
          <div className="flex items-center gap-3.5">
            <Link to="/">Home</Link>
            <svg
              viewBox="0 0 6 20"
              aria-hidden="true"
              className="h-5 w-auto text-neutral-400 dark:text-neutral-500"
            >
              <path
                d="M4.878 4.34H3.551L.27 16.532h1.327l3.281-12.19z"
                fill="currentColor"
              />
            </svg>
          </div>
        </li>
        <li>
          <div className="flex items-center gap-3.5">
            <Link to={categorySlug ? `/shop?category=${categorySlug}` : "/shop"}>{category || "Shop"}</Link>
            <svg
              viewBox="0 0 6 20"
              aria-hidden="true"
              className="h-5 w-auto text-neutral-400 dark:text-neutral-500"
            >
              <path
                d="M4.878 4.34H3.551L.27 16.532h1.327l3.281-12.19z"
                fill="currentColor"
              />
            </svg>
          </div>
        </li>
        <li>
          <span
            aria-current="page"
            className="text-neutral-500 dark:text-neutral-400"
          >
            {productName}
          </span>
        </li>
      </ol>
    </nav>
  );
}

function AddToCartButton({ loading, added, disabled, label = "Add to cart" }) {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      className={`flex-1 relative isolate inline-flex items-center justify-center gap-x-2 rounded-full border text-[length:var(--type-md)]/6 font-medium focus-visible:outline-2 focus-visible:outline-offset-4 border-transparent bg-zinc-900 text-white before:absolute before:inset-0 before:-z-10 before:rounded-full before:bg-zinc-900 before:shadow-sm after:absolute after:inset-0 after:-z-10 after:rounded-full hover:brightness-110 active:scale-[.985] disabled:opacity-75 disabled:cursor-not-allowed transition-all px-4 py-2.5 sm:px-6 sm:py-3 sm:text-[length:var(--type-base)]/6 cursor-pointer dark:bg-white dark:text-zinc-950 dark:before:hidden dark:border-white/5 ${loading ? "cursor-not-allowed opacity-80" : ""
        }`}
    >
      {loading ? (
        <span className="inline-flex items-center justify-center gap-2">
          <svg
            className="h-5 w-5 animate-spin text-current"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="3"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
          <span className="font-medium sm:ml-1">Adding to cart…</span>
        </span>
      ) : added ? (
        <span className="eco-rise inline-flex items-center gap-2">
          <DrawnCheck />
          Added
        </span>
      ) : (
        <>
          {/* Shopping bag icon - hidden on mobile */}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            color="currentColor"
            className="hidden sm:block"
            strokeWidth="1.5"
            stroke="currentColor"
          >
            <path
              d="M7.00003 6C7.00003 7.65685 8.34318 9 10 9C11.6569 9 13 7.65685 13 6"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.5"
            />
            <path
              d="M11.1118 3H8.88827C6.21723 3 4.88171 3 4.01971 3.82064C3.15772 4.64128 3.08364 5.98325 2.93548 8.66719L2.60427 14.6672C2.44028 17.6379 2.35829 19.1233 3.24033 20.0616C4.12238 21 5.60061 21 8.55706 21H11.443C14.3995 21 15.8777 21 16.7597 20.0616C17.6418 19.1233 17.5598 17.6379 17.3958 14.6672L17.0645 8.66717C16.9164 5.98324 16.8423 4.64127 15.9803 3.82064C15.1183 3 13.7828 3 11.1118 3Z"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.5"
            />
            <path
              d="M12.8883 3H15.1118C17.7828 3 19.1183 3 19.9803 3.82064C20.8423 4.64127 20.9164 5.98324 21.0645 8.66717L21.3958 14.6672C21.5598 17.6379 21.6418 19.1233 20.7597 20.0616C19.8777 21 18.3995 21 15.443 21H12.5571"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.5"
            />
          </svg>
          <span className="sm:ml-2.5">{label}</span>
        </>
      )}
    </button>
  );
}

const buyable = (v) => v.isActive !== false && (v.inStock ?? v.stock > 0);
const matchesColour = (v, colour) => !colour || v.colorName === colour;
const sizeSystem = (v) => v.sizeSystem || "UNSPECIFIED";
const sizeOf = (v) => v?.size ? { label: v.size, system: sizeSystem(v) } : null;
const matchesSize = (v, size) => size ? v.size === size.label && sizeSystem(v) === size.system : !v.size;

export default function ProductInfo({
  product,
  selectedColor: controlledColor,
  onColorChange,
}) {
  const { name = "Product", rating = 0, reviews = 0, category = "" } = product || {};

  const variants = useMemo(
    () => (Array.isArray(product?.variants) ? product.variants.filter((v) => v.isActive !== false) : []),
    [product?.variants],
  );

  // Start on the product's signature colourway (first buyable size), so the
  // page opens on the colour matching the listing title/hero photo.
  const preferredColor = defaultColorName(product);
  const initial =
    variants.find((v) => (!preferredColor || v.colorName === preferredColor) && buyable(v)) ??
    variants.find(buyable) ??
    variants[0] ??
    null;
  const [internalColor, setInternalColor] = useState(initial?.colorName ?? null);
  const isControlledColor = controlledColor !== undefined;
  const selectedColor = isControlledColor ? controlledColor : internalColor;
  const [selectedSize, setSelectedSize] = useState(() => sizeOf(initial));
  const [quantity, setQuantity] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const [justAdded, showAdded] = useBriefly();
  const { addToCart } = useCart();

  useEffect(() => {
    const nextColor = initial?.colorName ?? null;
    if (!isControlledColor) setInternalColor(nextColor);
    onColorChange?.(nextColor);
    setSelectedSize(sizeOf(initial));
    setQuantity(1);
    // Only when a different product loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  const colourVariants = variants.filter((v) => matchesColour(v, selectedColor));
  const singleSize = colourVariants.length > 0 && colourVariants.every((v) => v.sizeSystem === "ONE_SIZE");
  const selectedVariant = singleSize
    ? colourVariants.find(buyable) ?? colourVariants[0]
    : colourVariants.find((v) => matchesSize(v, selectedSize)) ?? null;
  const needsSize = !selectedVariant && colourVariants.some((v) => v.size && buyable(v));

  // Keep the shopper's size only when it can be bought in the new colour.
  const chooseColour = (colour) => {
    if (!isControlledColor) setInternalColor(colour);
    onColorChange?.(colour);
    if (!variants.some((v) => matchesColour(v, colour) && matchesSize(v, selectedSize) && buyable(v))) {
      setSelectedSize(null);
    }
    setQuantity(1);
  };

  const availablePrices = colourVariants.filter(buyable).map((v) => Number(v.price)).filter(Number.isFinite);
  const lowestPrice = availablePrices.length ? Math.min(...availablePrices) : null;
  const price = selectedVariant?.price ?? lowestPrice ?? product?.price ?? "0";
  const startsAt = !selectedVariant && availablePrices.some((amount) => amount > lowestPrice);
  // Before a size is chosen the page shows the cheapest buyable size's price,
  // so the original price has to come from that same size.
  const mrp = (selectedVariant ?? priceSourceVariant(colourVariants.filter(buyable)))?.compareAtPrice;
  const stock = selectedVariant && buyable(selectedVariant) ? Number(selectedVariant.stock) || 0 : 0;

  let stockLabel = "In stock";
  let stockTone = "ok";
  if (needsSize) {
    stockLabel = "Select a size";
    stockTone = "low";
  } else if (!selectedVariant) {
    stockLabel = "Sold out in this colour";
    stockTone = "out";
  } else if (stock <= 0) {
    stockLabel = "Out of stock";
    stockTone = "out";
  } else if (stock <= 3) {
    stockLabel = `${stock} left${selectedVariant.size && !singleSize ? " in this size" : ""}`;
    stockTone = "low";
  }
  // The automatic offer checkout gives one of the selected item. Keyed by
  // amount, so an answer for another size or colour is never shown.
  const offerAmount = selectedVariant ? String(price) : null;
  const [offerState, setOfferState] = useState({ amount: null, offer: null });
  useEffect(() => {
    if (!offerAmount) return undefined;
    let cancelled = false;
    offerApi
      .best(offerAmount)
      .then((offer) => {
        if (!cancelled) setOfferState({ amount: offerAmount, offer });
      })
      .catch(() => {
        // No offer is the safe answer when the lookup fails.
        if (!cancelled) setOfferState({ amount: offerAmount, offer: null });
      });
    return () => {
      cancelled = true;
    };
  }, [offerAmount]);
  const offer = offerState.amount === offerAmount ? offerState.offer : null;

  const canAdd = Boolean(selectedVariant && stock > 0);
  const orderQuantity = Math.min(quantity, Math.max(1, stock));

  const handleAddToCart = async (e) => {
    e.preventDefault();
    if (!product || isAdding) return;
    if (needsSize) {
      e.currentTarget.querySelector('input[data-size-option]:not(:disabled)')?.focus();
      return;
    }
    if (!canAdd) return;

    setIsAdding(true);
    try {
      // Pass the chosen variant explicitly; the card-level variantId is only
      // the listing-price variant and would ignore the shopper's choice.
      const result = await addToCart({ ...product, variantId: selectedVariant.id }, orderQuantity, selectedColor, selectedVariant.size, false);
      if (result?.skipped) return; // a second click while the first add is in flight
      if (!result?.ok) {
        toast.error(result?.error ?? "Could not add this to your cart.");
        return;
      }
      showAdded();
      showAddedToCartToast({
        product: { ...product, price },
        quantity: result.totalQuantity ?? orderQuantity,
        color: selectedColor || "",
        size: selectedVariant.size || "",
      });
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <div className="flex flex-col gap-y-10">
      {/* Header: Breadcrumb, Title, Price, Rating */}
      <div>
        <Breadcrumb productName={name} category={category} categorySlug={product?.categorySlug} />
        <h1 className="mt-4 text-[length:var(--type-2xl)] leading-tight font-semibold sm:text-[length:var(--type-3xl)]">
          {name}
        </h1>
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
          <RatingChip rating={rating} reviews={reviews} />
          <StockStatus label={stockLabel} tone={stockTone} />
        </div>
        <PriceBlock className="mt-6" price={price} mrp={mrp} startsAt={startsAt} offer={offer} />
      </div>

      {/* Form: Variants + Quantity + Add to Cart */}
      <form
        onSubmit={handleAddToCart}
      >
        <fieldset className="flex flex-col gap-y-10">
          <ProductVariants
            product={product}
            selectedColor={selectedColor}
            onColorChange={chooseColour}
            selectedSize={selectedSize}
              onSizeChange={(size) => {
                setSelectedSize(size);
                setQuantity(1);
              }}
          />
          <div className="flex gap-x-3.5">
            <QuantitySelector quantity={orderQuantity} max={stock} disabled={!canAdd || isAdding} onChange={setQuantity} />
            <AddToCartButton loading={isAdding} added={justAdded} disabled={!canAdd && !needsSize} label={needsSize ? "Select a size" : canAdd ? "Add to cart" : "Sold out"} />
          </div>
        </fieldset>
      </form>

      {/* Divider */}
      <hr
        role="presentation"
        className="w-full border-t border-neutral-950/10 dark:border-white/10"
      />

      {/* Accordion sections */}
      <ProductAccordion
        key={product.id}
        product={product}
        selectedColor={selectedColor}
        selectedVariant={selectedVariant}
      />

      {/* Policy Cards - visible only on xl+ */}
      <PolicyCards className="hidden xl:block" />
    </div>
  );
}
