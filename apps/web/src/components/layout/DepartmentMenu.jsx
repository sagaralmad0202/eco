import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

const OPEN_MS = 90; // not for a mouse that is only passing by
const CLOSE_MS = 180; // time to cross a corner on the way to a link
const TURN_MS = 120; // a mouse on its way to the list on the right crosses other rows
const ROW_REM = 2.5;

const row =
  "flex min-h-10 items-center rounded-lg px-3 py-2 text-sm/5 transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800";
const quiet = "text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white";

/** A list of categories; the one pointed at shows what is in it on the right. */
function Panel({ dept, animate, onPick }) {
  const groups = dept.children;
  const box = useRef(null);
  const timer = useRef(null);
  const [active, setActive] = useState(groups[0].slug);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Starts under the name, and moves left when the window ends before it does.
  useLayoutEffect(() => {
    const el = box.current;
    const start = el.parentElement.getBoundingClientRect().left;
    el.style.left = `${Math.min(0, window.innerWidth - 16 - el.offsetWidth - start)}px`;
  }, []);

  const point = (slug) => (event) => {
    clearTimeout(timer.current);
    if (slug === active) return;
    if (event.movementX > 0) timer.current = setTimeout(() => setActive(slug), TURN_MS);
    else setActive(slug);
  };

  // As tall as its longest list, so it keeps its size while the mouse moves down.
  const rows = Math.max(groups.length + 1, ...groups.map((group) => (group.children?.length ?? 0) + 2));
  return (
    <div
      ref={box}
      data-menu-panel
      className={`absolute top-full z-40 max-h-[calc(100dvh-6rem)] w-[31rem] overflow-y-auto overscroll-contain rounded-b-2xl border border-neutral-200 bg-white shadow-xl dark:border-neutral-700 dark:bg-neutral-900 ${
        animate ? "transition-opacity duration-150 ease-out motion-reduce:transition-none starting:opacity-0" : ""
      }`}
    >
      <div className="relative" style={{ minHeight: `${rows * ROW_REM + 1}rem` }}>
        <ul className="w-1/2 p-2">
          {groups.map((group) => {
            const isActive = group.slug === active;
            return (
              <li key={group.slug}>
                <Link
                  to={`/shop?category=${group.slug}`}
                  aria-expanded={isActive}
                  onMouseMove={point(group.slug)}
                  onMouseLeave={() => clearTimeout(timer.current)}
                  onFocus={() => setActive(group.slug)}
                  onClick={onPick}
                  className={`${row} justify-between gap-2 ${
                    isActive
                      ? "bg-neutral-100 font-semibold text-neutral-900 dark:bg-neutral-800 dark:text-white"
                      : quiet
                  }`}
                >
                  {group.name}
                  <svg
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    className="size-4 shrink-0"
                    aria-hidden="true"
                  >
                    <path d="m7.5 5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Link>
                {/* Inside its category, so that Tab goes from the category to what is in it. */}
                {isActive && (
                  <div className="absolute inset-y-0 right-0 w-1/2 border-l border-neutral-200 p-2 dark:border-neutral-700">
                    <p className="mb-0! flex min-h-10 items-center px-3 text-[13px]/5 font-medium text-fg-tertiary">
                      More in {group.name}
                    </p>
                    <ul>
                      {[{ slug: group.slug, name: "All" }, ...(group.children ?? [])].map((type) => (
                        <li key={type.slug}>
                          <Link to={`/shop?category=${type.slug}`} onClick={onPick} className={`${row} ${quiet}`}>
                            {type.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
          <li className="mt-2 border-t border-neutral-200 pt-2 dark:border-neutral-700">
            <Link
              to={`/shop?category=${dept.slug}`}
              onClick={onPick}
              className={`${row} font-semibold text-neutral-900 dark:text-white`}
            >
              Shop all {dept.name.toLowerCase()}
            </Link>
          </li>
        </ul>
      </div>
    </div>
  );
}

/** The departments in the header, each with a list of its categories. */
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
        className="menu-item relative flex h-[80px] items-center"
        onMouseEnter={() => soon(() => show(dept.slug), OPEN_MS)}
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
