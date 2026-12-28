import HeaderSkeleton from "./HeaderSkeleton";
import FooterSkeleton from "./FooterSkeleton";
import Bone from "./Bone";

/** The lines of the bag and its summary, in the places of the real ones (pages/Cart.jsx). */
export function CartContentSkeleton() {
  return (
    <div role="status" className="flex flex-col lg:flex-row">
      <span className="sr-only">Loading your cart</span>
      <div className="w-full divide-y divide-neutral-200 lg:w-[60%] xl:w-[55%] dark:divide-neutral-700">
        {[0, 1, 2].map((line) => (
          <div key={line} className="flex py-8 first:pt-0 last:pb-0 sm:py-10 xl:py-12">
            <Bone className="aspect-[8/9] w-[clamp(4.5rem,23vw,8rem)] shrink-0 self-start rounded-xl" />
            <div className="ml-3 flex min-h-36 min-w-0 flex-1 flex-col justify-between sm:ml-6">
              <div className="space-y-3">
                <Bone className="h-5 w-44 max-w-full" />
                <Bone className="h-4 w-28" />
              </div>
              <div className="flex items-end justify-between">
                <Bone className="h-7 w-20 rounded-full" />
                <Bone className="h-4 w-14" />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="my-10 shrink-0 border-t border-neutral-200 lg:mx-10 lg:my-0 lg:border-t-0 lg:border-l xl:mx-16 2xl:mx-20 dark:border-neutral-700" />

      <div className="flex-1">
        <Bone className="h-7 w-36" />
        <div className="mt-7 divide-y divide-neutral-200/70 dark:divide-neutral-700/80">
          {[0, 1, 2, 3].map((line) => (
            <div key={line} className="flex justify-between py-4 first:pt-0">
              <Bone className="h-[23px] w-28" />
              <Bone className="h-[23px] w-20" />
            </div>
          ))}
        </div>
        <div className="flex justify-between border-t border-neutral-200 pt-4 dark:border-neutral-700">
          <Bone className="h-[23px] w-28" />
          <Bone className="h-[23px] w-24" />
        </div>
        <Bone className="mt-8 h-12 w-full rounded-full" />
      </div>
    </div>
  );
}

export default function CartSkeleton() {
  return (
    <div className="nc-CartPage relative min-h-screen bg-white dark:bg-neutral-900">
      <div className="sticky top-0 z-50 border-b border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900">
        <HeaderSkeleton />
      </div>
      <main className="container px-4 py-16 text-left sm:px-8 lg:pt-20 lg:pb-28">
        <div className="mb-12 sm:mb-16">
          <Bone className="h-8 w-56 lg:h-10" />
          <Bone className="mt-5 h-6 w-44" />
        </div>
        <hr className="my-10 border-neutral-200 xl:my-12 dark:border-neutral-700" />
        <CartContentSkeleton />
      </main>
      <FooterSkeleton />
    </div>
  );
}
