import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import { fetchCategories, selectCategoriesRail } from "../../redux/slices/productsSlice";
import { productImageSources } from "../../utils/productImageSources";

/* ─── Asset Imports: Decorative SVGs (position-based) ─── */
import explore1SVG from "../../assets/explore1.bf5d4097.svg";
import explore2SVG from "../../assets/explore2.cc3caa5d.svg";
import explore3SVG from "../../assets/explore3.4ed3d7e1.svg";
import explore4SVG from "../../assets/explore4.4e804f1b.svg";
import explore5SVG from "../../assets/explore5.4c9535e0.svg";
import explore6SVG from "../../assets/explore6.77f242e1.svg";

/* ─── Department tabs (requirement.md §1: Women, Men, Accessories, Footwear, Jewellery, Beauty) ─── */
const DEPARTMENT_TABS = [
  {
    id: "women",
    icon: (
      <svg className="w-4 h-4 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="8" r="5" />
        <path d="M12 13v8" />
        <path d="M9 18h6" />
      </svg>
    ),
  },
  {
    id: "men",
    icon: (
      <svg className="w-4 h-4 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="10" cy="14" r="5" />
        <path d="M19 5l-5.4 5.4" />
        <path d="M15 5h4v4" />
      </svg>
    ),
  },
  {
    id: "accessories",
    icon: (
      <svg className="w-4 h-4 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3.74 18.55C4.94 20 7.17 20 11.64 20h.72c4.47 0 6.7 0 7.9-1.45M3.74 18.55C2.54 17.11 2.95 14.91 3.78 10.53 4.36 7.4 4.65 5.84 5.76 4.92M3.74 18.55s0 0 0 0m16.52 0c1.2-1.45.79-3.64-.04-8.03-.58-3.12-.88-4.68-1.99-5.6M20.26 18.55s0 0 0 0M18.24 4.92C17.12 4 15.54 4 12.36 4h-.72c-3.18 0-4.77 0-5.88.92" />
        <path d="M9 8c0 1.1.9 2 2 2h2c1.1 0 2-.9 2-2" />
      </svg>
    ),
  },
  {
    id: "footwear",
    icon: (
      <svg className="w-4 h-4 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M17.1801 18C19.5801 18 20.1801 16.65 20.1801 15V9C20.1801 7.35 19.5801 6 17.1801 6C14.7801 6 14.1801 7.35 14.1801 9V15C14.1801 16.65 14.7801 18 17.1801 18Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M6.81995 18C4.41995 18 3.81995 16.65 3.81995 15V9C3.81995 7.35 4.41995 6 6.81995 6C9.21995 6 9.81995 7.35 9.81995 9V15C9.81995 16.65 9.21995 18 6.81995 18Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M9.81995 12H14.1799" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M22.5 14.5V9.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M1.5 14.5V9.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: "jewellery",
    icon: (
      <svg className="w-4 h-4 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M16.7 18.98H7.30002C6.88002 18.98 6.41002 18.65 6.27002 18.25L2.13002 6.66999C1.54002 5.00999 2.23002 4.49999 3.65002 5.51999L7.55002 8.30999C8.20002 8.75999 8.94002 8.52999 9.22002 7.79999L10.98 3.10999C11.54 1.60999 12.47 1.60999 13.03 3.10999L14.79 7.79999C15.07 8.52999 15.81 8.75999 16.45 8.30999L20.11 5.69999C21.67 4.57999 22.42 5.14999 21.78 6.95999L17.74 18.27C17.59 18.65 17.12 18.98 16.7 18.98Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M6.5 22H17.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M9.5 14H14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: "beauty",
    icon: (
      <svg className="w-4 h-4 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M16.7 18.98H7.30002C6.88002 18.98 6.41002 18.65 6.27002 18.25L2.13002 6.66999C1.54002 5.00999 2.23002 4.49999 3.65002 5.51999L7.55002 8.30999C8.20002 8.75999 8.94002 8.52999 9.22002 7.79999L10.98 3.10999C11.54 1.60999 12.47 1.60999 13.03 3.10999L14.79 7.79999C15.07 8.52999 15.81 8.75999 16.45 8.30999L20.11 5.69999C21.67 4.57999 22.42 5.14999 21.78 6.95999L17.74 18.27C17.59 18.65 17.12 18.98 16.7 18.98Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M6.5 22H17.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M9.5 14H14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
];

const DECORATIONS = [explore1SVG, explore2SVG, explore3SVG, explore4SVG, explore5SVG, explore6SVG];
const MAX_TILES = 6;
const DEFAULT_TAB = "men";

// requirement.md §1 "Home page collections": the featured tiles and what they
// open. Inside a department tab each tile is scoped to that department.
const FEATURED_COLLECTIONS = [
  { name: "Accessories", department: "accessories" },
  { name: "Jeans", types: ["women-jeans", "men-jeans"] },
  { name: "Jackets", types: ["women-jackets", "men-jackets"] },
  { name: "T-Shirts", types: ["women-t-shirts", "men-t-shirts"] },
  { name: "Shoes", department: "footwear" },
  { name: "Coats", types: ["women-coats", "men-coats"] },
];

/** Every node below `node`, each with its parent, depth first. */
function descendants(node, parent = node) {
  return (node.children ?? []).flatMap((child) => [{ node: child, parent }, ...descendants(child, child)]);
}

/**
 * Up to six collections for one department: its featured tiles first, then
 * its categories, then its biggest product types. A collection holding the
 * same styles as one already shown (a category with a single type, say) is
 * skipped. The category tree only contains nodes with something to sell, so
 * an empty collection never gets a tile.
 */
function collectionTiles(department) {
  const below = descendants(department);
  const chosen = [];
  const sameStyles = (a, b) =>
    a.productCount === b.productCount &&
    (descendants(a).some((d) => d.node.slug === b.slug) || descendants(b).some((d) => d.node.slug === a.slug));
  const add = (node, name, badge) => {
    if (chosen.length >= MAX_TILES) return;
    if (chosen.some((tile) => tile.node.slug === node.slug || sameStyles(tile.node, node))) return;
    chosen.push({ node, name, badge });
  };

  for (const featured of FEATURED_COLLECTIONS) {
    if (featured.department) {
      if (featured.department === department.slug) add(department, featured.name, "All categories");
      continue;
    }
    const hit = below.find(({ node }) => featured.types.includes(node.slug));
    if (hit) add(hit.node, featured.name, hit.parent.name);
  }
  for (const category of department.children ?? []) add(category, category.name, department.name);
  const types = below
    .filter(({ node }) => !node.children?.length && node.parentId !== department.id)
    .sort((a, b) => b.node.productCount - a.node.productCount);
  for (const { node, parent } of types) add(node, node.name, parent.name);

  return chosen.map(({ node, name, badge }) => ({
    slug: node.slug,
    name,
    badge,
    image: node.image,
    count: `${node.productCount} ${node.productCount === 1 ? "product" : "products"}`,
    href: `/shop?category=${encodeURIComponent(node.slug)}`,
  }));
}

/* ─── Arrow Up-Right Icon (Heroicons solid) ─── */
const ArrowUpRightIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    data-slot="icon"
    className="size-6 text-neutral-500 transition-transform group-hover:translate-x-1 group-hover:-translate-y-1 group-hover:scale-110"
  >
    <path
      fillRule="evenodd"
      d="M8.25 3.75H19.5a.75.75 0 0 1 .75.75v11.25a.75.75 0 0 1-1.5 0V6.31L5.03 20.03a.75.75 0 0 1-1.06-1.06L17.69 5.25H8.25a.75.75 0 0 1 0-1.5Z"
      clipRule="evenodd"
    />
  </svg>
);

/* ─── Exploring Card Component ─── */
const ExploringCard = ({ card, index, fallbackIcon }) => {
  const sources = productImageSources(card.image);
  return (
    <div style={{ "--card-index": index }} className="group relative overflow-hidden rounded-3xl bg-white p-5 transition-shadow sm:p-8 dark:bg-neutral-900 text-left exploring-card cursor-pointer">
      <div className="absolute end-0 bottom-0 size-52 sm:size-64 xl:size-72">
        <img
          alt=""
          src={DECORATIONS[index % DECORATIONS.length]}
          width="358"
          height="376"
          loading="lazy"
          className="h-full w-full object-contain object-right-bottom opacity-60"
        />
      </div>

      <div className="flex flex-col justify-between" style={{ height: "292px" }}>
        <div className="flex items-center justify-between gap-x-2.5">
          <div className="flex h-20 w-20 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-neutral-100 text-neutral-500 dark:bg-neutral-800">
            {card.image ? (
              <img
                src={sources?.card ?? card.image}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="[&_svg]:h-8 [&_svg]:w-8">{fallbackIcon}</span>
            )}
          </div>

          <ArrowUpRightIcon />
        </div>

        <div className="mt-12" style={{ height: "64px" }}>
          <p className="truncate text-sm text-neutral-500 dark:text-neutral-400">
            {card.badge}
          </p>
          <h2 className="mt-2 text-2xl font-semibold sm:text-3xl">
            {card.name}
          </h2>
        </div>

        <p className="mt-10 text-sm text-neutral-500 sm:mt-20 dark:text-neutral-400">
          {card.count}
        </p>

        <Link
          className="absolute inset-0 z-10"
          to={card.href}
          aria-label={`Explore ${card.name}, ${card.count}`}
        />
      </div>
    </div>
  );
};

const SkeletonCard = () => (
  <div className="h-[332px] animate-pulse rounded-3xl bg-white sm:h-[356px] dark:bg-neutral-900" aria-hidden="true" />
);

/* ─── Main Component ─── */
const SectionStartExploring = () => {
  const dispatch = useAppDispatch();
  const categoriesRail = useAppSelector(selectCategoriesRail);
  const [activeTab, setActiveTab] = useState(DEFAULT_TAB);

  useEffect(() => {
    if (categoriesRail.status === "idle") dispatch(fetchCategories());
  }, [dispatch, categoriesRail.status]);

  // One tab per stocked department, in the order requirement.md lists them;
  // any other department follows in menu order.
  const tabs = useMemo(() => {
    const order = DEPARTMENT_TABS.map((tab) => tab.id);
    const rank = (slug) => (order.includes(slug) ? order.indexOf(slug) : order.length);
    return [...(categoriesRail.items ?? [])]
      .map((department, menuIndex) => ({ department, menuIndex }))
      .sort((a, b) => rank(a.department.slug) - rank(b.department.slug) || a.menuIndex - b.menuIndex)
      .map(({ department }) => ({
        id: department.slug,
        label: department.name,
        icon: DEPARTMENT_TABS.find((tab) => tab.id === department.slug)?.icon ?? DEPARTMENT_TABS[2].icon,
        cards: collectionTiles(department),
      }))
      .filter((tab) => tab.cards.length > 0);
  }, [categoriesRail.items]);

  const active = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];
  const loading = !tabs.length && (categoriesRail.status === "idle" || categoriesRail.status === "loading");
  if (!tabs.length && !loading) return null;

  return (
    <div className="relative pt-24 pb-20 lg:pt-28">
      {/* ── Background Section ── */}
      <div
        className="nc-BackgroundSection absolute inset-y-0 w-[calc(100%+2*var(--store-gutter))] xl:max-w-[1340px] 2xl:max-w-(--breakpoint-2xl) left-1/2 transform -translate-x-1/2 xl:rounded-[40px] z-0 bg-neutral-100/70 dark:bg-black/20"
      />

      {/* ── Content ── */}
      <div className="relative w-full">
        {/* ─ Header: Title + Tabs ─ */}
        <div className="relative flex flex-col justify-between sm:flex-row sm:items-end mb-12 text-neutral-900 lg:mb-14 dark:text-neutral-50">
          {/* Title */}
          <div className="mx-auto flex w-full flex-col items-center text-center">
            <h2
              className="justify-center text-[#111827] dark:text-neutral-50 text-3xl md:text-4xl 2xl:text-5xl font-semibold"
              style={{
                fontFamily: 'Poppins, "Poppins Fallback"',
              }}
            >
              Start exploring.
            </h2>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="relative mb-12 flex w-full justify-center lg:mb-14">
          <ul
            className="hidden-scrollbar flex overflow-x-auto rounded-full bg-white p-1 shadow-lg dark:bg-neutral-800"
          >
            {tabs.map((tab) => {
              const isActive = active?.id === tab.id;
              return (
                <li key={tab.id} className="relative">
                  <button
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={`block cursor-pointer rounded-full font-medium whitespace-nowrap px-4 py-2.5 sm:text-sm sm:px-6 sm:py-3 capitalize transition-colors ${isActive
                      ? "bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-900"
                      : "text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
                      }`}
                    style={{
                      border: "none",
                      fontFamily: 'Poppins, "Poppins Fallback"',
                      fontSize: "14px",
                    }}
                  >
                    <div className="flex items-center justify-center gap-x-2 sm:gap-x-3">
                      <span className="-ml-0.5 inline-block">{tab.icon}</span>
                      <span>{tab.label}</span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* ─ Grid of Cards ─ */}
        <div className="home-collection-grid grid gap-4 md:gap-7 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
          {loading
            ? Array.from({ length: MAX_TILES }, (_, index) => <SkeletonCard key={index} />)
            : active.cards.map((card, index) => (
                <ExploringCard
                  key={`${active.id}-${card.slug}`}
                  card={card}
                  index={index}
                  fallbackIcon={active.icon}
                />
              ))}
        </div>

        {/* ─ Explore All Button ─ */}
        <div className="mt-10 sm:mt-20 flex justify-center">
          <Link
            to="/shop"
            className="group relative isolate inline-flex items-center justify-center gap-x-2.5 rounded-full border border-neutral-200 bg-white px-5 py-3 sm:px-6 sm:py-3.5 text-[15px] font-medium text-neutral-900 transition-all hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"
            style={{ fontFamily: 'Poppins, "Poppins Fallback"' }}
          >
            Explore all collections
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5 text-neutral-500 transition-transform group-hover:translate-x-1 dark:text-neutral-400 dark:group-hover:text-neutral-100"
            >
              <path d="M5 12h14"></path>
              <path d="M12 5l7 7-7 7"></path>
            </svg>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default SectionStartExploring;
