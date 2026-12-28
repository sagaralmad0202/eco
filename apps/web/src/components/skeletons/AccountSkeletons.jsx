import HeaderSkeleton from "./HeaderSkeleton";
import FooterSkeleton from "./FooterSkeleton";
import Bone from "./Bone";

const many = (count, draw) => Array.from({ length: count }, (_, index) => draw(index));

/** Two orders of the history, in the size of the real cards (pages/Account.jsx). */
export function OrdersSkeleton() {
  return (
    <div role="status" className="space-y-10 sm:space-y-12">
      <span className="sr-only">Loading your orders</span>
      {many(2, (order) => (
        <div key={order} className="overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700">
          <div className="flex flex-col bg-neutral-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-8 dark:bg-neutral-800/5">
            <div className="space-y-2.5 py-1">
              <Bone className="h-4 w-40" />
              <Bone className="h-3.5 w-48" />
              <Bone className="h-3.5 w-60 max-w-full" />
            </div>
            <div className="mt-3 flex gap-x-1.5 sm:mt-0">
              <Bone className="h-11 w-28 rounded-full" />
              <Bone className="h-11 w-28 rounded-full" />
            </div>
          </div>
          <div className="divide-y divide-neutral-200 border-t border-neutral-200 p-2 sm:p-8 dark:divide-neutral-700 dark:border-neutral-700">
            {many(3, (item) => (
              <div key={item} className="flex py-4 first:pt-0 last:pb-0 sm:py-7">
                <Bone className="h-24 w-16 shrink-0 rounded-xl sm:w-20" />
                <div className="ml-4 flex flex-1 flex-col justify-between py-1">
                  <div className="space-y-2.5">
                    <Bone className="h-4 w-36 max-w-full" />
                    <Bone className="h-3.5 w-20" />
                  </div>
                  <Bone className="h-3.5 w-12" />
                </div>
                <Bone className="h-4 w-16" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** One order: the way back, its number, and what was bought (pages/OrderDetail.jsx). */
export function OrderDetailSkeleton() {
  return (
    <div role="status" className="mx-auto max-w-4xl space-y-8 py-8 text-left">
      <span className="sr-only">Loading your order</span>
      <Bone className="h-5 w-32" />
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-2.5">
          <Bone className="h-4 w-52" />
          <Bone className="h-8 w-72 max-w-full" />
        </div>
        <Bone className="h-[42px] w-56 rounded-full" />
      </div>
      {many(2, (item) => (
        <div key={item} className="overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800">
          <div className="grid grid-cols-1 gap-6 p-6 sm:p-8 md:grid-cols-12">
            <div className="flex gap-4 sm:gap-6 md:col-span-6">
              <Bone className="h-32 w-24 shrink-0 rounded-xl sm:h-36 sm:w-28" />
              <div className="space-y-3 py-1">
                <Bone className="h-4 w-32" />
                <Bone className="h-3.5 w-20" />
                <Bone className="h-3.5 w-12" />
              </div>
            </div>
            {many(2, (column) => (
              <div key={column} className="space-y-3 md:col-span-3">
                <Bone className="h-4 w-28" />
                <Bone className="h-3.5 w-32" />
                <Bone className="h-3.5 w-36" />
                <Bone className="h-3.5 w-24" />
              </div>
            ))}
          </div>
          <div className="space-y-4 border-t border-neutral-200 bg-neutral-50/50 p-6 sm:p-8 dark:border-neutral-800 dark:bg-neutral-800/20">
            <Bone className="h-4 w-60 max-w-full" />
            <Bone className="h-2 w-full rounded-full" />
            <Bone className="h-3.5 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** The account area while its code loads: name, sections, and the panel that was asked for. */
export default function AccountSkeleton({ children }) {
  return (
    <div className="min-h-screen bg-white dark:bg-neutral-950">
      <div className="sticky top-0 z-50 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <HeaderSkeleton />
      </div>
      <main className="container text-left">
        <div className="mx-auto max-w-4xl pt-10 sm:pt-12 lg:pt-16">
          <Bone className="mt-5 h-8 w-28 lg:h-9" />
          <Bone className="mt-5 h-6 w-48" />
          <div className="mt-8 flex gap-x-6 overflow-hidden border-b border-line py-4 md:gap-x-10">
            {many(6, (tab) => (
              <Bone key={tab} className="h-5 w-20 shrink-0 sm:h-6" />
            ))}
          </div>
        </div>
        <div className="mx-auto max-w-4xl pt-10 pb-16 sm:pt-12 lg:pb-24">
          {children ?? (
            <div className="w-full max-w-xl space-y-6">
              <Bone className="h-7 w-56" />
              {many(4, (field) => (
                <div key={field} className="space-y-2">
                  <Bone className="h-4 w-24" />
                  <Bone className="h-[52px] w-full rounded-input" />
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
      <FooterSkeleton />
    </div>
  );
}
