import { useCallback, useEffect, lazy, Suspense } from "react";
import { Routes, Route, Navigate, useLocation, useMatch, useSearchParams } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import Header from "./components/layout/Header";
import HeroSection from "./components/home/HeroSection";
import SectionHowItWork from "./components/home/SectionHowItWork";
import ProtectedRoute from "./components/auth/ProtectedRoute";

import Footer from "./components/layout/Footer";
import ScrollToTop from "./components/layout/ScrollToTop";
import ErrorBoundary from "./components/common/ErrorBoundary";
import OfflineBanner from "./components/common/OfflineBanner";
import PageSkeleton from "./components/skeletons/PageSkeleton";
import ShopSkeleton from "./components/skeletons/ShopSkeleton";
import CartSkeleton from "./components/skeletons/CartSkeleton";
import HeaderSkeleton from "./components/skeletons/HeaderSkeleton";
import FooterSkeleton from "./components/skeletons/FooterSkeleton";
import ProductDetailsSkeleton from "./components/product/ProductDetailsSkeleton";
import SectionSliderProductCardSkeleton from "./components/skeletons/SectionSliderProductCardSkeleton";
import SectionSliderLargeProductSkeleton from "./components/skeletons/SectionSliderLargeProductSkeleton";
import SectionSpecialOfferSkeleton from "./components/skeletons/SectionSpecialOfferSkeleton";
import SectionStartExploringSkeleton from "./components/skeletons/SectionStartExploringSkeleton";
import SectionDiscoverMoreSkeleton from "./components/skeletons/SectionDiscoverMoreSkeleton";
import SectionFindFavoriteSkeleton from "./components/skeletons/SectionFindFavoriteSkeleton";

// Below-fold homepage sections — lazy loaded so the page is interactive faster
const SectionSliderProductCard = lazy(() => import("./components/home/SectionSliderProductCard"));
const SectionSliderLargeProduct = lazy(() => import("./components/home/SectionSliderLargeProduct"));
const SectionSpecialOffer = lazy(() => import("./components/home/SectionSpecialOffer"));
const SectionStartExploring = lazy(() => import("./components/home/SectionStartExploring"));
const SectionDiscoverMore = lazy(() => import("./components/home/SectionDiscoverMore"));
const SectionFindFavorite = lazy(() => import("./components/home/SectionFindFavorite"));
const QuickViewPanel = lazy(() => import("./components/product/QuickViewPanel"));

// Pages — lazy loaded so only the current route's code is fetched
const SignUp = lazy(() => import("./pages/SignUp"));
const Login = lazy(() => import("./pages/Login"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const OAuthCallback = lazy(() => import("./pages/OAuthCallback"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Cart = lazy(() => import("./pages/Cart"));
const Checkout = lazy(() => import("./pages/Checkout"));
const Account = lazy(() => import("./pages/Account"));
const SaleCollection = lazy(() => import("./pages/SaleCollection"));
const ProductPage = lazy(() => import("./pages/ProductPage"));
const OrderSuccessful = lazy(() => import("./pages/OrderSuccessful"));
const OrderDetail = lazy(() => import("./pages/OrderDetail"));
const Contact = lazy(() => import("./pages/Contact"));
const Privacy = lazy(() => import("./pages/Privacy"));
const RedisMonitor = lazy(() => import("./pages/admin/RedisMonitor"));
const NotFound = lazy(() => import("./pages/NotFound"));

import { useAppDispatch, useAppSelector } from "./redux/hooks";
import { openQuickView, closeQuickView, selectQuickViewProduct, selectIsQuickViewOpen } from "./redux/slices/uiSlice";
import {
  initializeAuth,
  selectIsAuthenticated,
  selectIsAuthInitialized,
} from "./redux/slices/authSlice";
import { fetchCart, resetCartState } from "./redux/slices/cartSlice";
import { fetchWishlist, resetWishlistState } from "./redux/slices/wishlistSlice";
import { useLiveNotifications } from "./hooks/useLiveNotifications";

function HomePage() {
  const dispatch = useAppDispatch();
  const activeProduct = useAppSelector(selectQuickViewProduct);
  const isOpen = useAppSelector(selectIsQuickViewOpen);

  const handleQuickView = useCallback((product) => {
    dispatch(openQuickView(product));
  }, [dispatch]);

  const handleCloseQuickView = useCallback(() => {
    dispatch(closeQuickView());
  }, [dispatch]);

  return (
    <div className="nc-PageHome2 relative">
      <div className="sticky top-0 z-50 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <Header />
      </div>
      <HeroSection />
      <div className="relative container mx-auto px-4 sm:px-8 my-12 flex flex-col gap-y-14 sm:my-16 sm:gap-y-20 lg:my-28 lg:gap-y-28">
        <SectionHowItWork />
        <Suspense
          fallback={
            <div className="flex flex-col gap-y-24 lg:gap-y-28">
              <SectionSliderProductCardSkeleton />
              <SectionSpecialOfferSkeleton />
              <SectionSliderLargeProductSkeleton />
              <SectionStartExploringSkeleton />
              <SectionDiscoverMoreSkeleton />
              <SectionFindFavoriteSkeleton />
            </div>
          }
        >
          <SectionSliderProductCard onQuickView={handleQuickView} />
          <SectionSpecialOffer />
          <SectionSliderLargeProduct />
          <SectionStartExploring />
          <SectionDiscoverMore />
          <SectionFindFavorite onQuickView={handleQuickView} />
        </Suspense>
      </div>
      <Footer />

      {/* Quick View Slide-in Panel — lazy loaded, only rendered on interaction */}
      <Suspense fallback={null}>
        <QuickViewPanel
          isOpen={isOpen}
          onClose={handleCloseQuickView}
          product={activeProduct}
        />
      </Suspense>
    </div>
  );
}



/** Search lives in the shop now; old /search?q= links keep working. */
function SearchRedirect() {
  const [params] = useSearchParams();
  const term = (params.get("q") || params.get("search") || "").trim();
  return <Navigate to={term ? `/shop?search=${encodeURIComponent(term)}` : "/shop"} replace />;
}

export default function App() {
  const dispatch = useAppDispatch();
  const location = useLocation();
  const isOAuthCallback = Boolean(useMatch("/oauth/callback"));
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const isAuthInitialized = useAppSelector(selectIsAuthInitialized);

  useEffect(() => {
    // The callback establishes its own session through the one-time code exchange.
    if (!isOAuthCallback && !isAuthInitialized) dispatch(initializeAuth());
  }, [dispatch, isOAuthCallback, isAuthInitialized]);

  useLiveNotifications(isAuthInitialized && isAuthenticated);

  // Synchronize cart & wishlist when session initializes or changes
  useEffect(() => {
    if (!isAuthInitialized) return;

    if (isAuthenticated) {
      dispatch(fetchCart());
      dispatch(fetchWishlist());
      return;
    }

    dispatch(resetCartState());
    dispatch(resetWishlistState());
    dispatch(fetchCart());
  }, [dispatch, isAuthenticated, isAuthInitialized]);

  const renderRouteSkeleton = () => {
    const path = location.pathname;
    if (path.startsWith("/products/")) {
      return (
        <div className="bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-200 min-h-screen">
          <div className="sticky top-0 z-50 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
            <HeaderSkeleton />
          </div>
          <main className="container mt-5 lg:mt-11 min-h-[60vh] px-4">
            <ProductDetailsSkeleton />
          </main>
          <FooterSkeleton />
        </div>
      );
    }
    if (
      path === "/shop" ||
      path.startsWith("/collections") ||
      path.startsWith("/collection") ||
      path === "/sale-collection" ||
      path.startsWith("/search")
    ) {
      return <ShopSkeleton />;
    }
    if (path === "/cart" || path === "/checkout") {
      return <CartSkeleton />;
    }
    return <PageSkeleton />;
  };

  return (
    <>
      <ScrollToTop />
      <Toaster position="top-right" />
      <OfflineBanner />

      {/* Outside Suspense so a failed lazy chunk is caught too. Keyed by path:
          navigating away from a crashed page clears the error. */}
      <ErrorBoundary resetKey={location.pathname}>
      <Suspense fallback={renderRouteSkeleton()}>
        <Routes>
          {/* Auth Public Pages */}
          <Route path="/signup" element={<SignUp />} />
          <Route path="/login" element={<Login />} />
          {/* Public: the backend's social-login redirect lands here with a
              one-time code, which this page swaps for a session. */}
          <Route path="/oauth/callback" element={<OAuthCallback />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          {/* Public: the sign-up form links here, before anyone has an account. */}
          <Route path="/privacy" element={<Privacy />} />

          {/* Shopping is public: anyone can browse, search, view products and fill a bag.
              The backend keeps a guest bag in a cookie and merges it into the account at sign-in. */}
          <Route path="/" element={<HomePage />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/shop" element={<SaleCollection />} />
          <Route path="/collections" element={<Navigate to="/shop" replace />} />
          <Route path="/collections/*" element={<Navigate to="/shop" replace />} />
          <Route path="/collection" element={<Navigate to="/shop" replace />} />
          <Route path="/collection/*" element={<Navigate to="/shop" replace />} />
          <Route path="/sale-collection" element={<Navigate to="/shop" replace />} />
          {/* Legacy bag links (requirement §6) open Accessories → Bags. */}
          <Route path="/bags" element={<Navigate to="/shop?category=accessories-bags" replace />} />
          <Route path="/products/:slug" element={<ProductPage />} />
          <Route path="/search" element={<SearchRedirect />} />
          <Route path="/contact" element={<Contact />} />

          {/* Sign-in required: pages that show or change a shopper's own data. The shopper
              comes back here after signing in. Keep in step with utils/authRedirect.js. */}
          <Route path="/checkout" element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
          <Route path="/account" element={<ProtectedRoute><Account initialTab="Settings" /></ProtectedRoute>} />
          <Route path="/account-wishlists" element={<ProtectedRoute><Account initialTab="Wishlists" /></ProtectedRoute>} />
          <Route path="/wishlist" element={<ProtectedRoute><Account initialTab="Wishlists" /></ProtectedRoute>} />
          <Route path="/orders" element={<ProtectedRoute><Account initialTab="Orders history" /></ProtectedRoute>} />
          <Route path="/account-password" element={<ProtectedRoute><Account initialTab="Change password" /></ProtectedRoute>} />
          <Route path="/account-billing" element={<ProtectedRoute><Account initialTab="Billing" /></ProtectedRoute>} />
          <Route path="/account-notifications" element={<ProtectedRoute><Account initialTab="Notifications" /></ProtectedRoute>} />
          <Route path="/order-successful" element={<ProtectedRoute><OrderSuccessful /></ProtectedRoute>} />
          <Route path="/orders/:orderId" element={<ProtectedRoute><OrderDetail /></ProtectedRoute>} />
          <Route path="/admin/redis-monitor" element={<ProtectedRoute><RedisMonitor /></ProtectedRoute>} />
          <Route path="/redis-monitor" element={<Navigate to="/admin/redis-monitor" replace />} />

          {/* Unknown addresses get a helpful page, never the sign-in screen. */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      </ErrorBoundary>
    </>
  );
}
