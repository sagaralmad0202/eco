import HeaderSkeleton from "./HeaderSkeleton";
import Bone from "./Bone";

const Card = ({ children }) => (
  <div className="rounded-xl border border-neutral-200 p-5 sm:p-6 dark:border-neutral-700">
    <div className="flex items-center gap-4">
      <Bone className="size-6 shrink-0 rounded-full" />
      <div className="min-w-0 grow space-y-2.5">
        <Bone className="h-4 w-44 max-w-full" />
        <Bone className="h-4 w-56 max-w-full" />
      </div>
      <Bone className="h-9 w-20 shrink-0 rounded-full" />
    </div>
    {children}
  </div>
);

/** Contact, address and payment on the left, the bag on the right (pages/Checkout.jsx). */
export function CheckoutContentSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-10 lg:flex-row lg:gap-20">
      <span className="sr-only">Loading the checkout</span>
      <div className="w-full space-y-6 lg:w-[56%]">
        <Card />
        <Card>
          <div className="mt-8 grid gap-6 sm:grid-cols-2">
            {Array.from({ length: 6 }, (_, field) => (
              <div key={field} className="space-y-2">
                <Bone className="h-4 w-24" />
                <Bone className="h-[42px] w-full rounded-full" />
              </div>
            ))}
          </div>
        </Card>
        <Card />
      </div>
      <div className="grow space-y-8">
        <Bone className="h-6 w-36" />
        {Array.from({ length: 2 }, (_, item) => (
          <div key={item} className="flex gap-6">
            <Bone className="h-36 w-24 shrink-0 rounded-xl sm:w-32" />
            <div className="min-w-0 grow space-y-3">
              <Bone className="h-5 w-40 max-w-full" />
              <Bone className="h-4 w-24" />
            </div>
          </div>
        ))}
        <Bone className="h-12 w-full rounded-full" />
      </div>
    </div>
  );
}

export default function CheckoutSkeleton() {
  return (
    <div className="min-h-screen bg-white dark:bg-neutral-900">
      <div className="sticky top-0 z-50 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <HeaderSkeleton />
      </div>
      <main className="container px-4 py-8 text-left sm:px-8 sm:py-16 lg:pt-20 lg:pb-28">
        <div className="mb-6 sm:mb-16">
          <Bone className="h-9 w-44 lg:h-10" />
          <Bone className="mt-3.5 h-5 w-44 sm:mt-5 sm:h-6" />
        </div>
        <CheckoutContentSkeleton />
      </main>
    </div>
  );
}
