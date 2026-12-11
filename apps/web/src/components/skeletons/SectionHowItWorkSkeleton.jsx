import React from 'react';

const SectionHowItWorkSkeleton = ({ className = "" }) => {
  return (
    <div 
      className={`nc-SectionHowItWork w-full ${className}`}
    >
      <div className="relative grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-10 lg:grid-cols-4 xl:gap-20">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="relative mx-auto flex w-full max-w-xs flex-col items-center gap-2"
          >
            <div className="mb-3 sm:mb-6 max-w-[140px] w-full mx-auto">
              <div className="rounded-3xl bg-neutral-200 dark:bg-neutral-800 animate-pulse w-full aspect-square"></div>
            </div>
            <div className="text-center flex flex-col items-center w-full">
              <div className="h-6 w-16 rounded-md bg-neutral-200 dark:bg-neutral-800 animate-pulse"></div>
              <div className="mt-[20px] h-6 w-32 rounded bg-neutral-200 dark:bg-neutral-800 animate-pulse"></div>
              <div className="mt-4 h-4 w-full rounded bg-neutral-200 dark:bg-neutral-800 animate-pulse"></div>
              <div className="mt-2 h-4 w-4/5 rounded bg-neutral-200 dark:bg-neutral-800 animate-pulse"></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default SectionHowItWorkSkeleton;
