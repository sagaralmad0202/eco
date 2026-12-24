import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { productImageSources } from "../../utils/productImageSources";

const OPEN_MS = 90; // not for a mouse that is only passing by
const CLOSE_MS = 180; // time to cross a corner on the way to a link

const row = "-mx-3 block rounded-lg px-3 transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800";

function Panel({ dept, animate, onPick }) {
  const groups = dept.children;
  return (
    <div
      data-menu-panel
      // The shadow is what dims the page. It is cut off at the top, so the header stays clear.
      className={`pointer-events-auto absolute top-full left-1/2 z-40 max-h-[calc(100dvh-6rem)] w-screen -translate-x-1/2 overflow-y-auto overscroll-contain border-t border-neutral-200 bg-white shadow-[0_0_0_100vmax_rgb(0_0_0/0.3)] [clip-path:inset(0_-100vmax_-100vmax)] dark:border-neutral-700 dark:bg-neutral-900 ${
        animate ? "transition-opacity duration-150 ease-out motion-reduce:transition-none starting:opacity-0" : ""
      }`}
    >
      <div className="container mx-auto flex justify-center gap-12 px-4 py-9 sm:px-8">
        <div>
          <div
            className="grid gap-x-10"
            style={{ gridTemplateColumns: `repeat(${Math.min(groups.length, 4)}, minmax(0, 11.5rem))` }}
          >
            {groups.map((group) => (
              <div key={group.slug} className="min-w-0 pb-4">
                <Link
                  to={`/shop?category=${group.slug}`}
                  onClick={onPick}
                  className={`${row} py-2 text-[15px]/6 font-semibold text-neutral-900 dark:text-white`}
                >
                  {group.name}
                </Link>
                <ul className="mt-1">
                  {(group.children ?? []).map((type) => (
                    <li key={type.slug}>
                      <Link
                        to={`/shop?category=${type.slug}`}
                        onClick={onPick}
                        className={`${row} py-1.5 text-sm/6 text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white`}
                      >
                        {type.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <Link
            to={`/shop?category=${dept.slug}`}
            onClick={onPick}
            className={`${row} mt-2 w-fit py-2 text-sm/6 font-semibold text-neutral-900 dark:text-white ${dept.image ? "xl:hidden" : ""}`}
          >
            Shop all {dept.name.toLowerCase()} <span aria-hidden="true">→</span>
          </Link>
        </div>
        {dept.image && (
          <Link
            to={`/shop?category=${dept.slug}`}
            onClick={onPick}
            className="group/photo relative hidden h-80 w-64 shrink-0 overflow-hidden rounded-2xl bg-neutral-100 xl:block dark:bg-neutral-800"
          >
            <img
              src={productImageSources(dept.image)?.retina ?? dept.image}
              alt=""
              className="size-full object-cover object-top transition-transform duration-500 ease-out group-hover/photo:scale-[1.03] motion-reduce:transition-none"
            />
            <span className="absolute inset-x-3 bottom-3 rounded-full bg-white px-4 py-2.5 text-center text-sm/5 font-semibold text-neutral-900 shadow-sm">
              Shop all {dept.name.toLowerCase()} <span aria-hidden="true">→</span>
            </span>
          </Link>
        )}
      </div>
    </div>
  );
}

/** The departments in the header, each with a sheet of its categories. */
export default function DepartmentMenu({ departments }) {
  // `animate` only when it opens: going from one department to the next must not blink.
  const [open, setOpen] = useState({ slug: null, animate: false });
  const timer = useRef(null);
  const skipFocus = useRef(false);

  const show = useCallback((slug) => {
    clearTimeout(timer.current);
    setOpen((now) => (now.slug === slug ? now : { slug, animate: !now.slug }));
  }, []);
  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setOpen({ slug: null, animate: false });
  }, []);
  const soon = (work, ms) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(work, ms);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  // Escape works for the mouse too, wherever the focus is.
  useEffect(() => {
    if (!open.slug) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      const item = document.activeElement?.closest("[data-department]");
      if (item && document.activeElement.closest("[data-menu-panel]")) {
        skipFocus.current = true; // back on the name, without opening it again
        item.querySelector("a").focus();
        skipFocus.current = false;
      }
      hide();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open.slug, hide]);

  return departments.map((dept) => {
    const isOpen = open.slug === dept.slug;
    const hasPanel = dept.children?.length > 0;
    return (
      <li
        key={dept.slug}
        data-department
        className="menu-item flex h-[80px] items-center"
        onMouseEnter={() => soon(() => show(dept.slug), open.slug ? 0 : OPEN_MS)}
        onMouseLeave={() => soon(hide, CLOSE_MS)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) hide();
        }}
      >
        <Link
          className={`flex items-center gap-1 self-center rounded-full px-4 py-2.5 text-sm font-medium hover:bg-neutral-100 hover:text-neutral-900 lg:text-[15px] xl:px-5 dark:text-white dark:hover:bg-neutral-800 dark:hover:text-white ${
            isOpen ? "bg-neutral-100 text-neutral-900 dark:bg-neutral-800" : "text-neutral-700"
          }`}
          to={`/shop?category=${dept.slug}`}
          aria-expanded={hasPanel ? isOpen : undefined}
          onFocus={() => {
            if (!skipFocus.current) show(dept.slug);
          }}
          onClick={hide}
        >
          {dept.name}
          {hasPanel && (
            <svg
              viewBox="0 0 20 20"
              fill="currentColor"
              className={`size-4 text-fg-tertiary transition-transform ${isOpen ? "rotate-180" : ""}`}
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                clipRule="evenodd"
              />
            </svg>
          )}
        </Link>
        {isOpen && hasPanel && <Panel dept={dept} animate={open.animate} onPick={hide} />}
      </li>
    );
  });
}
