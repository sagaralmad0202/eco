import HeaderSkeleton from "./HeaderSkeleton";
import FooterSkeleton from "./FooterSkeleton";
import ProductCardSkeleton from "./ProductCardSkeleton";
import Bone from "./Bone";

/** The row of departments, while they are on their way. */
export function DepartmentsSkeleton() {
  return (
    <div className="flex gap-2 overflow-hidden" aria-hidden="true">
      {[50, 88, 63, 118, 62].map((width, index) => (
        <Bone key={index} className="h-11 shrink-0 rounded-full" style={{ width }} />
      ))}
    </div>
  );
}

/** The whole shop page, in the places of the real one (pages/SaleCollection.jsx). */
export default function ShopSkeleton() {
  return (
    <div className="nc-SaleCollection relative min-h-screen bg-white dark:bg-neutral-900">
      <div className="sticky top-0 z-50 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <HeaderSkeleton />
      </div>
      <div className="container mx-auto px-4 pt-8 pb-12 text-left sm:px-8 sm:pt-10 lg:pt-10 lg:pb-20">
        <Bone className="h-5 w-12" />
        <Bone className="mt-3 h-9 w-48 sm:h-10" />
        <Bone className="mt-3 h-6 w-20" />
        <div className="mt-7">
          <DepartmentsSkeleton />
        </div>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 pt-8 dark:border-neutral-800">
          <div className="flex gap-2">
            <Bone className="h-11 w-[162px] rounded-full" />
            <Bone className="h-11 w-[101px] rounded-full" />
          </div>
          <Bone className="h-10 w-[135px] rounded-full" />
        </div>
        <div className="catalog-grid mt-8 w-full lg:mt-10">
          {Array.from({ length: 8 }, (_, index) => (
            <ProductCardSkeleton key={index} gridMode />
          ))}
        </div>
      </div>
      <FooterSkeleton />
    </div>
  );
}
