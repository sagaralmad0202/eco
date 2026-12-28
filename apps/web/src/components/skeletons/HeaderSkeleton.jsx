import Logo from "../common/Logo";
import Bone from "./Bone";

/** The bar at the top, in the places of the real one (layout/Header.jsx). */
export default function HeaderSkeleton() {
  return (
    <div className="relative w-full bg-white dark:bg-black">
      <div className="container relative mx-auto flex h-16 items-center justify-between bg-white px-4 sm:px-8 lg:h-20 dark:bg-neutral-900">
        <div className="flex size-11 shrink-0 items-center justify-center lg:hidden">
          <Bone className="size-6" />
        </div>
        <div className="ms-1 me-auto text-neutral-950 max-[24rem]:[&_svg]:w-[5.25rem] max-[21.5rem]:[&_svg]:w-16 sm:ms-4 lg:ms-0 dark:text-neutral-50">
          <Logo />
        </div>
        <div className="absolute inset-x-0 hidden h-full items-center justify-center gap-10 lg:flex">
          {[1, 2, 3, 4].map((item) => (
            <Bone key={item} className="h-5 w-16" />
          ))}
        </div>
        <div className="flex h-full items-center sm:gap-x-1.5">
          {[1, 2, 3].map((item) => (
            <div key={item} className="flex size-11 shrink-0 items-center justify-center">
              <Bone className="size-6 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
