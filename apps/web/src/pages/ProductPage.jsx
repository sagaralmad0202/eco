import { useState, useCallback, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import productsApi from "../services/productsApi";
import { toCardProduct, imagesForColor, defaultColorName } from "../utils/productAdapter";
import Header from "../components/layout/Header";
import Footer from "../components/layout/Footer";
import ProductGallery from "../components/product/ProductGallery";
import ProductInfo from "../components/product/ProductInfo";
import PolicyCards from "../components/product/PolicyCards";
import ProductDetailsSkeleton from "../components/product/ProductDetailsSkeleton";
import ReviewsSection from "../components/product/ReviewsSection";
import RelatedProducts from "../components/product/RelatedProducts";
import QuickViewPanel from "../components/product/QuickViewPanel";
import PromoBanner from "../components/common/PromoBanner";
import { ErrorState, SlowNotice } from "../components/common/RequestState";
import { useApiRequest } from "../hooks/useApiRequest";
import { ErrorType } from "../services/http/errors";

export default function ProductPage() {
  const { slug, id } = useParams();
  const productParam = id || slug;

  // Loading → success → error lives in useApiRequest. Changing product aborts
  // the previous request, and the loader is derived from "has this product's
  // request settled?", so it cannot get stuck on after a failure.
  const {
    data: product,
    loading,
    isSlow,
    error,
    retry,
    mutate: updateProduct,
  } = useApiRequest(productParam ? `product:${productParam}` : null, async ({ signal }) => {
    const res = await productsApi.getBySlug(productParam, { signal });
    return res?.data ? toCardProduct(res.data) : null;
  });

  // Only a real "not there" answer shows the not-found screen. Network,
  // timeout and server failures get an error state with Retry instead —
  // before, every failure claimed the product did not exist.
  // 410: the product belonged to a range the store no longer sells.
  let unavailable = null;
  if (error?.type === ErrorType.NOT_FOUND) unavailable = error.status === 410 ? "retired" : "missing";
  else if (!loading && !error && productParam && product === null) unavailable = "missing";

  const [colorSelection, setColorSelection] = useState({
    productId: null,
    color: null,
  });

  const activeColor =
    colorSelection.productId === product?.id
      ? colorSelection.color
      : (defaultColorName(product) ??
        product?.variants?.find(
          (v) => v.isActive !== false && (v.inStock ?? v.stock > 0),
        )?.colorName ??
        product?.variants?.[0]?.colorName ??
        null);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [productParam]);

  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [quickViewOpen, setQuickViewOpen] = useState(false);

  const handleQuickView = useCallback((prod) => {
    setQuickViewProduct(prod);
    setQuickViewOpen(true);
  }, []);

  const handleCloseQuickView = useCallback(() => {
    setQuickViewOpen(false);
  }, []);

  const handleSummaryUpdate = useCallback((summaryData) => {
    if (summaryData && typeof summaryData.totalReviews === "number") {
      updateProduct((prev) => {
        if (!prev) return prev;
        if (
          prev.rating === summaryData.averageRating &&
          prev.reviews === summaryData.totalReviews
        ) {
          return prev;
        }
        return {
          ...prev,
          rating: summaryData.averageRating,
          reviews: summaryData.totalReviews,
        };
      });
    }
  }, [updateProduct]);

  return (
    <div className="bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-200">
      {/* Header */}
      <div className="relative z-50 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <Header />
      </div>

      {/* Main Content */}
      <main className="container mt-5 lg:mt-11 min-h-[60vh]">
        {loading ? (
          <>
            <ProductDetailsSkeleton />
            <SlowNotice show={isSlow} className="pb-8" />
          </>
        ) : unavailable ? (
          <div className="text-center py-20">
            <h2 className="text-[length:var(--type-2xl)] font-semibold mb-2">
              {unavailable === "retired" ? "This item is no longer sold" : "Product not found"}
            </h2>
            <p className="text-neutral-500 mb-6 max-w-md mx-auto">
              {unavailable === "retired"
                ? "This item is no longer available. Your earlier orders are unaffected."
                : "We couldn't find this product. It may have been removed."}
            </p>
            <Link
              to="/shop"
              className="inline-flex items-center justify-center rounded-full bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 px-6 py-3 text-[length:var(--type-base)] font-medium hover:bg-neutral-800 transition-colors"
            >
              Shop all
            </Link>
          </div>
        ) : error ? (
          <ErrorState error={error} onRetry={retry} />
        ) : product ? (
          <>
            {/* Product Section: Gallery + Info */}
            <div className="lg:flex">
              {/* Gallery - Left side */}
              <div className="w-full lg:w-[55%]">
                <ProductGallery
                  images={imagesForColor(product, activeColor)}
                  product={product}
                  selectedColor={activeColor}
                />
              </div>

              {/* Info - Right side */}
              <div className="w-full pt-10 lg:w-[45%] lg:pt-0 lg:pl-7 xl:pl-9 2xl:pl-10 lg:sticky lg:top-8 lg:self-start">
                <ProductInfo
                  product={product}
                  selectedColor={activeColor}
                  onColorChange={(color) =>
                    setColorSelection({ productId: product.id, color })
                  }
                />
              </div>
            </div>

            {/* Below-fold sections */}
            <div className="mt-12 flex flex-col gap-y-10 sm:mt-16 sm:gap-y-16">
              {/* Policy Cards - visible only below xl */}
              <PolicyCards className="block xl:hidden" />

              {/* Divider */}
              <hr
                role="presentation"
                className="w-full border-t border-neutral-950/10 dark:border-white/10"
              />

              {/* Reviews */}
              <ReviewsSection
                productId={
                  typeof product?.id === "string" && product.id.length > 10
                    ? product.id
                    : (product?.slug || productParam)
                }
                onSummaryUpdate={handleSummaryUpdate}
              />

              {/* Divider */}
              <hr
                role="presentation"
                className="mt-10 w-full border-t border-neutral-950/10 dark:border-white/10"
              />

              {/* Related Products */}
              <RelatedProducts
                currentProductId={product?.id}
                currentProductSlug={product?.slug}
                category={product?.categorySlug}
                onQuickView={handleQuickView}
              />
            </div>
          </>
        ) : null}
      </main>

      {/* Promo Banner with kid image */}
      <PromoBanner />

      {/* Footer */}
      <Footer />

      {/* Quick View Modal */}
      <QuickViewPanel
        isOpen={quickViewOpen}
        onClose={handleCloseQuickView}
        product={quickViewProduct}
      />
    </div>
  );
}
