import { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { useCart } from "../../hooks/useCart";
import { showAddedToCartToast } from "../cartToast";
import ProductVariants from "./ProductVariants";
import QuantitySelector from "./QuantitySelector";
import ProductAccordion from "./ProductAccordion";
import PolicyCards from "./PolicyCards";
import { formatInr } from "../../utils/currency";
import { defaultColorName } from "../../utils/productAdapter";

function Breadcrumb({ productName, category, categorySlug }) {
  return (
    <nav
      aria-label="Breadcrumb"
      className="text-xs font-medium text-neutral-900 sm:text-sm/6 dark:text-neutral-300"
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

function PriceBadge({ price, oldPrice }) {
  const currentNum = parseFloat(price);
  const oldNum = oldPrice ? parseFloat(oldPrice) : null;
  const hasDiscount = oldNum && oldNum > currentNum;
  const discountPercent = hasDiscount ? Math.round(((oldNum - currentNum) / oldNum) * 100) : null;

  return (
    <div className="flex items-baseline gap-3">
      <span className="text-3xl font-extrabold tracking-tight text-neutral-900 dark:text-neutral-50">
        {formatInr(price)}
      </span>
      {hasDiscount && (
        <>
          <span className="text-lg text-neutral-400 line-through dark:text-neutral-500">
            {formatInr(oldPrice)}
          </span>
          <span className="rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 px-2 py-0.5 text-xs font-bold text-red-600 dark:text-red-400">
            {discountPercent}% OFF
          </span>
        </>
      )}
    </div>
  );
}

function RatingAndStock({ rating, reviews, stockLabel, stockTone }) {
  const tones = {
    ok: { dot: "bg-emerald-500", text: "text-emerald-700 dark:text-emerald-400" },
    low: { dot: "bg-amber-500", text: "text-amber-700 dark:text-amber-400" },
    out: { dot: "bg-red-500", text: "text-red-600 dark:text-red-400" },
  };
  const tone = tones[stockTone] ?? tones.ok;
  const hasReviews = Number(reviews) > 0 && Number(rating) > 0;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <a href="#reviews" className="flex items-center text-sm font-medium hover:opacity-80 transition-opacity">
        {hasReviews ? (
          <>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-4 text-amber-400">
              <path fillRule="evenodd" d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.006 5.404.434c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.434 2.082-5.005Z" clipRule="evenodd" />
            </svg>
            <span className="ms-1.5 font-bold text-neutral-900 dark:text-neutral-100">{Number(rating).toFixed(1)}</span>
            <span className="ms-1 text-neutral-500 underline dark:text-neutral-400">
              ({reviews} {Number(reviews) === 1 ? "review" : "reviews"})
            </span>
          </>
        ) : (
          <span className="text-neutral-500 underline dark:text-neutral-400">No reviews yet</span>
        )}
      </a>
      <span className="text-neutral-300 dark:text-neutral-700">·</span>
      <div className="flex items-center gap-1.5 text-xs font-semibold" role="status">
        <span className={`inline-block size-2 rounded-full ${tone.dot}`} />
        <span className={tone.text}>{stockLabel}</span>
      </div>
    </div>
  );
}

function AddToCartButton({ loading, disabled, label = "Add to cart" }) {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      className={`flex-1 relative isolate inline-flex items-center justify-center gap-x-2 rounded-full border text-base/6 font-medium focus:outline-hidden border-transparent bg-zinc-900 text-white before:absolute before:inset-0 before:-z-10 before:rounded-full before:bg-zinc-900 before:shadow-sm after:absolute after:inset-0 after:-z-10 after:rounded-full hover:brightness-110 disabled:opacity-75 disabled:cursor-not-allowed transition-all px-4 py-2.5 sm:px-6 sm:py-3 sm:text-sm/6 cursor-pointer dark:bg-white dark:text-zinc-950 dark:before:hidden dark:border-white/5 ${
        loading ? "cursor-not-allowed opacity-80" : ""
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
          <span className="text-base/6 font-normal sm:ml-1">Adding to cart...</span>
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
          <span className="text-base/6 font-normal sm:ml-2.5">{label}</span>
        </>
      )}
    </button>
  );
}

const buyable = (v) => v.isActive !== false && (v.inStock ?? v.stock > 0);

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
  const [selectedSize, setSelectedSize] = useState(initial?.size ?? null);
  const [quantity, setQuantity] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const { addToCart } = useCart();

  useEffect(() => {
    const nextColor = initial?.colorName ?? null;
    if (!isControlledColor) setInternalColor(nextColor);
    onColorChange?.(nextColor);
    setSelectedSize(initial?.size ?? null);
    // Only when a different product loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  const matches = (v) =>
    (!selectedColor || !v.colorName || v.colorName === selectedColor) &&
    (!selectedSize || !v.size || v.size === selectedSize);
  const selectedVariant = variants.find(matches) ?? null;

  // Changing colour keeps the size when that colour has it in stock,
  // otherwise moves to the colour's first buyable size.
  const chooseColour = (colour) => {
    if (!isControlledColor) setInternalColor(colour);
    onColorChange?.(colour);
    const sameSize = variants.find((v) => v.colorName === colour && v.size === selectedSize && buyable(v));
    if (!sameSize) {
      const first = variants.find((v) => v.colorName === colour && buyable(v));
      setSelectedSize(first?.size ?? null);
    }
  };

  const price = selectedVariant?.price ?? product?.price ?? "0";
  const mrp = selectedVariant ? selectedVariant.compareAtPrice : product?.compareAtPrice;
  const stock = selectedVariant && buyable(selectedVariant) ? Number(selectedVariant.stock) || 0 : 0;

  let stockLabel = "In stock";
  let stockTone = "ok";
  if (!selectedVariant) {
    stockLabel = variants.length ? "Not available in this combination" : "Out of stock";
    stockTone = "out";
  } else if (stock <= 0) {
    stockLabel = "Out of stock";
    stockTone = "out";
  } else if (stock <= 5) {
    stockLabel = `Only ${stock} left`;
    stockTone = "low";
  }
  const canAdd = Boolean(selectedVariant && stock > 0);

  const handleAddToCart = async (e) => {
    e.preventDefault();
    if (!product || isAdding || !canAdd) return;

    setIsAdding(true);
    try {
      // Pass the chosen variant explicitly; the card-level variantId is only
      // the listing-price variant and would ignore the shopper's choice.
      const result = await addToCart({ ...product, variantId: selectedVariant.id }, quantity, selectedColor, selectedSize, false);
      if (!result?.ok) {
        toast.error(result?.error ?? "Could not add this to your cart.");
        return;
      }
      showAddedToCartToast({
        product: { ...product, price },
        quantity: result.totalQuantity ?? quantity,
        color: selectedColor || "",
        size: selectedSize || "",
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
        <h1 className="mt-4 text-2xl font-semibold sm:text-3xl">
          {name}
        </h1>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
          <PriceBadge price={price} oldPrice={mrp} />
          <div className="hidden h-6 border-l border-neutral-300 sm:block dark:border-neutral-700" />
          <RatingAndStock rating={rating} reviews={reviews} stockLabel={stockLabel} stockTone={stockTone} />
        </div>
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
            onSizeChange={setSelectedSize}
          />
          <div className="flex gap-x-3.5">
            <QuantitySelector onChange={setQuantity} />
            <AddToCartButton loading={isAdding} disabled={!canAdd} label={canAdd ? "Add to cart" : "Unavailable"} />
          </div>
        </fieldset>
      </form>

      {/* Divider */}
      <hr
        role="presentation"
        className="w-full border-t border-neutral-950/10 dark:border-white/10"
      />

      {/* Accordion sections */}
      <ProductAccordion careInstructions={product?.careInstructions} fabric={product?.fibreComposition || product?.fabric} />

      {/* Policy Cards - visible only on xl+ */}
      <PolicyCards className="hidden xl:block" />
    </div>
  );
}
