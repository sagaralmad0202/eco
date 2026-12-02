export default function HeroSectionSkeleton() {
  return (
    <div className="container" aria-hidden="true">
      <div className="store-hero animate-pulse rounded-2xl bg-neutral-100 dark:bg-neutral-800">
        <div className="store-hero-copy">
          <div className="h-5 w-40 rounded bg-neutral-200 dark:bg-neutral-700" />
          <div className="h-20 w-3/4 rounded bg-neutral-200 dark:bg-neutral-700" />
          <div className="h-11 w-40 rounded-full bg-neutral-200 dark:bg-neutral-700" />
        </div>
        <div className="store-hero-image bg-neutral-200 dark:bg-neutral-700" />
      </div>
    </div>
  );
}
