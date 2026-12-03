import { useState, useCallback, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import productsApi from "../services/productsApi";
import { toCardProduct, imagesForColor, defaultColorName } from "../utils/productAdapter";
import Header from "../components/layout/Header";
import Footer from "../components/layout/Footer";
import ProductGallery from "../components/product/ProductGallery";
import ProductInfo from "../components/product/ProductInfo";
import PolicyCards from "../components/product/PolicyCards";
import ProductDetails from "../components/product/ProductDetails";
import ProductDetailsSkeleton from "../components/product/ProductDetailsSkeleton";
import ReviewsSection from "../components/product/ReviewsSection";
import RelatedProducts from "../components/product/RelatedProducts";
import QuickViewPanel from "../components/QuickViewPanel";
import PromoBanner from "../components/search/PromoBanner";

export default function ProductPage() {
  const { slug, id } = useParams();
  const productParam = id || slug;

  const [fetchState, setFetchState] = useState({
    param: null,
    product: null,
    error: null,
  });
  const [colorSelection, setColorSelection] = useState({
    productId: null,
    color: null,
  });

  const loading = Boolean(productParam) && fetchState.param !== productParam;
  const product = fetchState.param === productParam ? fetchState.product : null;
  const error = fetchState.param === productParam ? fetchState.error : null;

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
    if (!productParam) return;

    let cancelled = false;

    productsApi
      .getBySlug(productParam)
      .then((res) => {
        if (cancelled) return;
        const adapted = res?.data ? toCardProduct(res.data) : null;
        setFetchState({
          param: productParam,
          product: adapted,
          error: adapted ? null : "missing",
        });
      })
      .catch((err) => {
        if (cancelled) return;
        // 410: the product belonged to a range the store no longer sells.
        setFetchState({
          param: productParam,
          product: null,
          error: err?.status === 410 ? "retired" : "missing",
        });
      });

    return () => {
      cancelled = true;
    };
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
      setFetchState((prev) => {
        if (!prev.product) return prev;
        if (
          prev.product.rating === summaryData.averageRating &&
          prev.product.reviews === summaryData.totalReviews
        ) {
          return prev;
        }
        return {
          ...prev,
          product: {
            ...prev.product,
            rating: summaryData.averageRating,
            reviews: summaryData.totalReviews,
          },
        };
      });
    }
  }, []);

  return (
    <div className="bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-200">
      {/* Header */}
      <div className="relative z-50 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <Header />
      </div>

      {/* Main Content */}
      <main className="container mt-5 lg:mt-11 min-h-[60vh]">
        {loading && !product ? (
          <ProductDetailsSkeleton />
        ) : error ? (
          <div className="text-center py-20">
            <h2 className="text-2xl font-semibold mb-2">
              {error === "retired" ? "This item is no longer sold" : "Product not found"}
            </h2>
            <p className="text-neutral-500 mb-6 max-w-md mx-auto">
              {error === "retired"
                ? "Eco now sells clothing only, so this item is no longer available. Your earlier orders are unaffected."
                : "We couldn't find this product. It may have been removed."}
            </p>
            <Link
              to="/shop"
              className="inline-flex items-center justify-center rounded-full bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 px-6 py-3 text-sm font-medium hover:bg-neutral-800 transition-colors"
            >
              Shop clothing
            </Link>
          </div>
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

              {/* Product Details */}
              <ProductDetails product={product} />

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
