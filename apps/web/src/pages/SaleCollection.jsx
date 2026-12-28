import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../redux/hooks";
import {
  fetchCatalogue,
  fetchCategories,
  selectCatalogueRail,
  selectCategoriesRail,
} from "../redux/slices/productsSlice";
import productsApi from "../services/productsApi";
import { findCategoryPath } from "../utils/productAdapter";
import Header from "../components/layout/Header";
import Footer from "../components/layout/Footer";
import ProductGrid from "../components/shop/ProductGrid";
import Pagination from "../components/shop/Pagination";
import SortDropdown from "../components/shop/SortDropdown";
import ChosenByExperts from "../components/shop/ChosenByExperts";
import QuickViewPanel from "../components/product/QuickViewPanel";
import PromoBanner from "../components/common/PromoBanner";
import RailNotice from "../components/common/RailNotice";
import { DepartmentsSkeleton } from "../components/skeletons/ShopSkeleton";
import { ShopCategoryDropdown, ShopFilterBar, ShopFilterDrawer } from "../components/shop/ShopFilters";
import {
  COLLECTION_LABELS,
  EMPTY_SELECTION,
  RELEVANCE,
  SORTS,
  appliedChips,
  readSelection,
  selectionCount,
  selectionQuery,
  writeSelection,
} from "../components/shop/filterState";

const PAGE_SIZE = 12;
const font = { fontFamily: "Poppins, 'Poppins Fallback', sans-serif" };

/** A row of department / category / type pills. */
function PillRow({ label, items, activeSlug, onSelect }) {
  return (
    <nav aria-label={label} className="hidden-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex w-max min-w-full list-none gap-2 p-0 sm:w-auto sm:min-w-0 sm:flex-wrap">
        {items.map((item) => {
          const active = item.slug === activeSlug;
          return (
            <li key={item.slug ?? "all"} className="shrink-0">
              <button
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => onSelect(item.slug)}
                className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-white ${
                  active
                    ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                    : "bg-white text-neutral-700 ring-1 ring-inset ring-neutral-300 hover:bg-neutral-50 dark:bg-neutral-900 dark:text-neutral-200 dark:ring-neutral-700 dark:hover:bg-neutral-800"
                }`}
                style={font}
              >
                {item.name}
                {item.productCount != null && (
                  <span className={`text-xs tabular-nums ${active ? "opacity-70" : "text-fg-tertiary"}`}>{item.productCount}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default function SaleCollection() {
  const dispatch = useAppDispatch();
  const catalogue = useAppSelector(selectCatalogueRail);
  const categoriesRail = useAppSelector(selectCategoriesRail);
  const [params, setParams] = useSearchParams();

  const category = params.get("category") || "";
  const collection = params.get("collection") || "";
  const search = (params.get("search") || params.get("q") || "").trim();
  const page = Math.max(1, Number(params.get("page")) || 1);
  const sortParam = params.get("sort");
  const sort = [...SORTS, RELEVANCE].some((s) => s.id === sortParam) ? sortParam : search ? "relevance" : "newest";
  const selection = useMemo(() => readSelection(params), [params]);

  const [facets, setFacets] = useState(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [quickViewOpen, setQuickViewOpen] = useState(false);

  useEffect(() => {
    if (!params.has("inStock")) return;
    const next = new URLSearchParams(params);
    next.delete("inStock");
    setParams(next, { replace: true });
  }, [params, setParams]);

  useEffect(() => {
    if (categoriesRail.status === "idle") dispatch(fetchCategories());
  }, [dispatch, categoriesRail.status]);

  // What the list is narrowed to before filters: category, collection, search.
  const baseQuery = useMemo(
    () => ({
      category: category || undefined,
      collection: collection || undefined,
      search: search || undefined,
    }),
    [category, collection, search],
  );
  const query = useMemo(
    () => ({ ...baseQuery, ...selectionQuery(selection), sort, page, limit: PAGE_SIZE }),
    [baseQuery, selection, sort, page],
  );

  // Changed filters cancel the requests for the old ones.
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = dispatch(fetchCatalogue(query));
    return () => request.abort();
  }, [dispatch, query, attempt]);

  useEffect(() => {
    const controller = new AbortController();
    productsApi
      .facets(query, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setFacets(data); })
      .catch(() => { if (!controller.signal.aborted) setFacets(null); });
    return () => controller.abort();
  }, [query]);

  // ── Browse tree ──
  const tree = useMemo(() => categoriesRail.items ?? [], [categoriesRail.items]);
  const path = useMemo(() => (category ? findCategoryPath(tree, category) : []), [tree, category]);
  const treeComing = tree.length === 0 && ["idle", "loading"].includes(categoriesRail.status);

  // An old link such as /shop?category=bags names a slug that is now an alias.
  // When it points at one live category, switch the URL to it so the heading,
  // breadcrumbs and filters match what is listed.
  const unknownCategory = categoriesRail.status === "succeeded" && category && path.length === 0 ? category : null;
  useEffect(() => {
    if (!unknownCategory) return undefined;
    let cancelled = false;
    productsApi
      .getCategory(unknownCategory)
      .then((res) => {
        const target = res?.data?.status === "alias" && res.data.categories?.length === 1 ? res.data.categories[0] : null;
        if (cancelled || !target) return;
        setParams((current) => {
          const next = new URLSearchParams(current);
          if (next.get("category") === unknownCategory) next.set("category", target);
          return next;
        }, { replace: true });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [unknownCategory, setParams]);
  const [department, cat, type] = path;
  const departmentNavigation = {
    label: "Departments",
    items: [{ name: "All", slug: null }, ...tree.map(({ name, slug }) => ({ name, slug }))],
    activeSlug: department?.slug ?? null,
  };
  const categoryItems = useMemo(() => {
    const optionTree = facets?.categories?.length ? facets.categories : tree;
    const selectedPath = category ? findCategoryPath(optionTree, category) : [];
    const selectedNode = selectedPath[selectedPath.length - 1];
    const nodes = selectedNode
      ? selectedNode.children ?? []
      : optionTree.flatMap((node) => node.children ?? []);
    const options = new Map();
    for (const node of nodes) {
      const key = node.name;
      const option = options.get(key) ?? {
        key: `${node.slug}:${key}`,
        name: node.name,
        slug: node.slug,
        slugs: [],
      };
      option.slugs.push(node.slug);
      options.set(key, option);
    }
    return [...options.values()];
  }, [tree, facets, category]);

  // The whole shop always has categories to choose from: keep their place free.
  const categoriesComing = treeComing && !category && categoryItems.length === 0;

  const update = (mutate) => {
    const next = new URLSearchParams(params);
    mutate(next);
    setParams(next);
  };
  const goToCategory = (slug) =>
    update((next) => {
      // A different part of the tree has different sizes and colours, so
      // filters are cleared along with the page.
      for (const key of ["category", "categories", "page", "sizes", "colors", "minPrice", "maxPrice", "price", "discount"]) next.delete(key);
      for (const key of [...next.keys()]) if (key.startsWith("attr.")) next.delete(key);
      if (slug) next.set("category", slug);
    });
  const setSelection = (nextSelection) => setParams(writeSelection(params, nextSelection));
  const setPage = (nextPage) => {
    update((next) => (nextPage > 1 ? next.set("page", String(nextPage)) : next.delete("page")));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const setSort = (label) => {
    const id = [...SORTS, RELEVANCE].find((s) => s.label === label)?.id ?? "newest";
    update((next) => {
      next.set("sort", id);
      next.delete("page");
    });
  };
  const clearSearch = () => update((next) => { next.delete("search"); next.delete("q"); next.delete("page"); });
  const clearCollection = () => update((next) => { next.delete("collection"); next.delete("page"); });

  // ── Heading ──
  const node = type ?? cat ?? department;
  let title = "Shop all";
  if (search) title = `Results for “${search}”`;
  else if (node) title = node.name;
  else if (collection) title = COLLECTION_LABELS[collection] ?? "Collection";
  if (!search && node && collection) title = `${COLLECTION_LABELS[collection] ?? ""} · ${node.name}`;

  const pagination = catalogue.pagination;
  const notice = catalogue.status === "succeeded" ? catalogue.notice : null;
  // "Showing results for “jeans” instead of “jens”", or the closest results
  // when nothing matched every word.
  const reading = search && catalogue.status === "succeeded" ? catalogue.search : null;
  if (notice) title = notice.name;
  const total = notice ? null : pagination?.total ?? facets?.total ?? null;
  const chips = appliedChips(selection, facets, categoryItems);
  const sortOptions = (search ? [RELEVANCE, ...SORTS] : SORTS).map((s) => s.label);
  const sortLabel = [...SORTS, RELEVANCE].find((s) => s.id === sort)?.label ?? "Newest";
  const loading = catalogue.status === "loading" || catalogue.status === "idle";

  const handleQuickView = useCallback((product) => {
    setQuickViewProduct(product);
    setQuickViewOpen(true);
  }, []);
  const handleCloseQuickView = useCallback(() => setQuickViewOpen(false), []);

  return (
    <div className="nc-SaleCollection relative">
      <div className="sticky top-0 z-50 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <Header />
      </div>

      <div className="container mx-auto flex flex-col gap-y-14 px-4 pt-8 pb-12 sm:px-8 sm:pt-10 lg:gap-y-20 lg:pt-10 lg:pb-20">
        <div>
          {/* Breadcrumb + heading */}
          <nav aria-label="Breadcrumb" className="text-sm text-neutral-500 dark:text-neutral-400" style={font}>
            <ol className="flex flex-wrap items-center gap-2">
              <li>
                <button type="button" onClick={() => goToCategory(null)} className="cursor-pointer hover:text-neutral-900 dark:hover:text-white">
                  Shop
                </button>
              </li>
              {path.map((n, i) => (
                <li key={n.slug} className="flex items-center gap-2">
                  <span aria-hidden="true">/</span>
                  {i === path.length - 1 ? (
                    <span aria-current="page" className="text-neutral-900 dark:text-neutral-100">{n.name}</span>
                  ) : (
                    <button type="button" onClick={() => goToCategory(n.slug)} className="cursor-pointer hover:text-neutral-900 dark:hover:text-white">
                      {n.name}
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </nav>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-neutral-900 sm:text-4xl dark:text-neutral-50" style={font}>
            {title}
          </h1>
          <p className="mt-3 text-base text-neutral-500 dark:text-neutral-400" style={font} aria-live="polite">
            {total == null ? " " : `${total} ${total === 1 ? "style" : "styles"}`}
          </p>
          {reading?.relaxedQuery ? (
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400" style={font}>
              No exact match for “{search}”. Showing results for{" "}
              <span className="font-medium text-neutral-900 dark:text-neutral-100">“{reading.relaxedQuery}”</span>.
            </p>
          ) : reading?.correctedQuery ? (
            <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400" style={font}>
              Showing results for <span className="font-medium text-neutral-900 dark:text-neutral-100">“{reading.correctedQuery}”</span> instead of “{search}”.
            </p>
          ) : null}
          {(search || collection) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {search && (
                <button type="button" onClick={clearSearch} className="flex cursor-pointer items-center gap-1.5 rounded-full bg-neutral-100 px-3 py-1.5 text-sm dark:bg-neutral-800">
                  Search: {search}
                  <span aria-hidden="true">×</span>
                  <span className="sr-only">Clear search</span>
                </button>
              )}
              {collection && (
                <button type="button" onClick={clearCollection} className="flex cursor-pointer items-center gap-1.5 rounded-full bg-neutral-100 px-3 py-1.5 text-sm dark:bg-neutral-800">
                  {COLLECTION_LABELS[collection] ?? collection}
                  <span aria-hidden="true">×</span>
                  <span className="sr-only">Show all, not only {COLLECTION_LABELS[collection] ?? collection}</span>
                </button>
              )}
            </div>
          )}

          {/* Department tabs stay visible; the next category level is a dropdown below. */}
          {(tree.length > 0 || treeComing) && (
            <div className="mt-7">
              {treeComing ? <DepartmentsSkeleton /> : <PillRow {...departmentNavigation} onSelect={goToCategory} />}
            </div>
          )}

          {/* Filters + sort */}
          <div className={`mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 pt-8 dark:border-neutral-800 ${notice ? "hidden" : ""}`}>
            <div className="hidden lg:block">
              <ShopFilterBar
                facets={facets}
                selection={selection}
                onChange={setSelection}
                categoryItems={categoryItems}
                categoriesComing={categoriesComing}
              />
            </div>
            <div className="flex items-center gap-2 lg:hidden">
              <ShopCategoryDropdown
                categoryItems={categoryItems}
                categoriesComing={categoriesComing}
                selection={selection}
                onChange={setSelection}
              />
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                className="relative flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium ring-2 ring-inset ring-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:ring-white dark:focus-visible:outline-white"
                style={font}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-[18px]" aria-hidden="true">
                  <path d="M4 7h10M18 7h2M4 17h2M10 17h10" strokeLinecap="round" />
                  <circle cx="16" cy="7" r="2" />
                  <circle cx="8" cy="17" r="2" />
                </svg>
                Filters
                {selectionCount(selection, categoryItems) > 0 && (
                  <span className="absolute top-0 -right-0.5 flex size-[18px] items-center justify-center rounded-full bg-black text-[10px] font-semibold text-white ring-2 ring-white">
                    {selectionCount(selection, categoryItems)}
                  </span>
                )}
              </button>
            </div>
            <SortDropdown selected={sortLabel} onChange={setSort} options={sortOptions} />
          </div>

          {chips.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-2" aria-label="Applied filters">
              {chips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setSelection(chip.remove(selection))}
                  className="flex cursor-pointer items-center gap-1.5 rounded-full bg-neutral-100 px-3 py-1.5 text-sm hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700"
                >
                  {chip.label}
                  <span aria-hidden="true">×</span>
                  <span className="sr-only">Remove filter</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSelection(EMPTY_SELECTION)}
                className="cursor-pointer px-2 text-sm font-medium underline underline-offset-4"
              >
                Clear all
              </button>
            </div>
          )}

          {/* Grid */}
          <div className="mt-8 lg:mt-10">
            {catalogue.status === "failed" ? (
              <RailNotice status="failed" error="We’re having trouble loading this content." onRetry={() => setAttempt((n) => n + 1)} />
            ) : notice ? (
              <EmptyState
                title={`${notice.name} is no longer sold`}
                body={notice.message}
                action={<Link to="/shop" className="rounded-full bg-neutral-900 px-6 py-3 text-sm font-medium text-white dark:bg-white dark:text-neutral-900">Shop all</Link>}
              />
            ) : !loading && catalogue.items.length === 0 ? (
              <EmptyState
                title="No styles match"
                body={selectionCount(selection, categoryItems) ? "Try removing a filter to see more." : search ? "Try a different word, or browse by category." : "Nothing here yet. Check back soon."}
                action={
                  selectionCount(selection, categoryItems) ? (
                    <button type="button" onClick={() => setSelection(EMPTY_SELECTION)} className="cursor-pointer rounded-full bg-neutral-900 px-6 py-3 text-sm font-medium text-white dark:bg-white dark:text-neutral-900">
                      Clear filters
                    </button>
                  ) : search || category || collection ? (
                    <Link to="/shop" className="rounded-full bg-neutral-900 px-6 py-3 text-sm font-medium text-white dark:bg-white dark:text-neutral-900">Shop all</Link>
                  ) : null
                }
              />
            ) : (
              <ProductGrid products={catalogue.items} loading={loading} onQuickView={handleQuickView} />
            )}
          </div>
        </div>

        {catalogue.status === "succeeded" && pagination && (
          <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={setPage} />
        )}
      </div>

      <div className="relative border-t border-neutral-200 bg-neutral-50 py-16 lg:py-24 dark:border-neutral-800 dark:bg-neutral-900/50">
        <ChosenByExperts />
      </div>

      <PromoBanner />
      <Footer />

      <ShopFilterDrawer
        open={mobileFiltersOpen}
        onClose={() => setMobileFiltersOpen(false)}
        facets={facets}
        selection={selection}
        onChange={setSelection}
        categoryItems={categoryItems}
      />

      <QuickViewPanel isOpen={quickViewOpen} onClose={handleCloseQuickView} product={quickViewProduct} />
    </div>
  );
}

function EmptyState({ title, body, action }) {
  return (
    // Tall enough that what follows the products does not jump into view.
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center py-20 text-center" role="status">
      <h2 className="text-xl font-semibold text-neutral-900 dark:text-neutral-100">{title}</h2>
      <p className="mt-2 text-neutral-500 dark:text-neutral-400">{body}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
