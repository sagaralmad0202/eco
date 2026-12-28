import AccountSkeleton, { OrderDetailSkeleton, OrdersSkeleton } from "./AccountSkeletons";
import Bone from "./Bone";
import CartSkeleton from "./CartSkeleton";
import CheckoutSkeleton from "./CheckoutSkeleton";
import FooterSkeleton from "./FooterSkeleton";
import HeaderSkeleton from "./HeaderSkeleton";
import PageSkeleton from "./PageSkeleton";
import ShopSkeleton from "./ShopSkeleton";
import WishlistSkeleton from "./WishlistSkeleton";
import ProductDetailsSkeleton from "../product/ProductDetailsSkeleton";

function WithHeader({ children }) {
  return (
    <div className="min-h-screen bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-200">
      <div className="sticky top-0 z-50 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <HeaderSkeleton />
      </div>
      {children}
      <FooterSkeleton />
    </div>
  );
}

/** Sign in, sign up and the password pages: a heading and a narrow form, no header. */
function FormPageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-md space-y-6 px-4 pt-16">
      <Bone className="mx-auto h-10 w-40" />
      <Bone className="h-11 w-full" />
      <Bone className="h-[74px] w-full" />
      <Bone className="h-[74px] w-full" />
      <Bone className="h-12 w-full rounded-full" />
    </div>
  );
}

const FORM_PAGES = ["/login", "/signup", "/forgot-password", "/reset-password", "/oauth/callback"];
const SHOP_PAGES = ["/shop", "/collection", "/collections", "/sale-collection", "/search", "/bags"];
const under = (path, pages) => pages.some((page) => path === page || path.startsWith(`${page}/`));

/** While a page's code (or the session it needs) is on its way: the outline of that page. */
export default function RouteSkeleton({ path }) {
  if (path === "/") return <PageSkeleton />;
  if (under(path, SHOP_PAGES)) return <ShopSkeleton />;
  if (under(path, FORM_PAGES)) return <FormPageSkeleton />;
  if (path === "/cart") return <CartSkeleton />;
  if (path === "/checkout") return <CheckoutSkeleton />;
  if (path === "/orders") {
    return (
      <AccountSkeleton>
        <Bone className="mb-12 h-8 w-44" />
        <OrdersSkeleton />
      </AccountSkeleton>
    );
  }
  if (path === "/account-wishlists" || path === "/wishlist") {
    return (
      <AccountSkeleton>
        <Bone className="mb-12 h-8 w-32" />
        <WishlistSkeleton count={3} />
      </AccountSkeleton>
    );
  }
  if (path.startsWith("/orders/")) {
    return (
      <AccountSkeleton>
        <OrderDetailSkeleton />
      </AccountSkeleton>
    );
  }
  if (path.startsWith("/account")) return <AccountSkeleton />;
  if (path.startsWith("/products/")) {
    return (
      <WithHeader>
        <main className="container mt-5 min-h-[60vh] px-4 lg:mt-11">
          <ProductDetailsSkeleton />
        </main>
      </WithHeader>
    );
  }
  return (
    <WithHeader>
      <main className="container min-h-[60vh] space-y-6 px-4 py-16 sm:px-8 lg:py-20">
        <Bone className="h-10 w-56" />
        <Bone className="h-4 w-full max-w-xl" />
        <Bone className="h-4 w-full max-w-lg" />
        <Bone className="h-4 w-2/3 max-w-md" />
      </main>
    </WithHeader>
  );
}
