import { useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAppSelector } from "../../redux/hooks";
import { selectCategoriesRail } from "../../redux/slices/productsSlice";
import { useSearchSuggestions } from "../../hooks/useSearchSuggestions";
import {
  clearRecentSearches,
  readRecentSearches,
  removeRecentSearch,
  saveRecentSearch,
} from "../../utils/recentSearches";
import { productImageSources } from "../../utils/productImageSources";
import { formatInrShort } from "../../utils/currency";

// Search box with typeahead (SRC-001), shared by the header's search panel
// and the mobile menu. It follows the WAI-ARIA combobox pattern: focus stays
// in the input, the arrow keys move a highlighted option in the listbox, Enter
// opens it (or searches everything when nothing is highlighted) and Escape
// closes the list.

const POPULAR_LIMIT = 6;

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const styles = (count) => `${count} ${count === 1 ? "style" : "styles"}`;

/** Bolds each typed word where it starts a word, the way the server matched it. */
function Highlight({ text, words }) {
  if (!words.length) return text;
  const alternatives = [...words].sort((a, b) => b.length - a.length).map(escapeRegExp).join("|");
  const parts = String(text).split(new RegExp(`(?<![a-z0-9])(${alternatives})`, "gi"));
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <mark key={index} className="bg-transparent font-semibold text-current">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

/** The biggest categories, for an empty search box and for "no results". */
function popularCategories(departments) {
  const nodes = departments
    .flatMap((department) => (department.children ?? []).map((node) => ({ ...node, department: department.name })))
    .sort((a, b) => (b.productCount ?? 0) - (a.productCount ?? 0))
    .slice(0, POPULAR_LIMIT);
  const names = nodes.map((node) => node.name);
  return nodes.map((node) => ({
    slug: node.slug,
    // "Women · Indian Wear" only when another department has an "Indian Wear" too.
    label: names.indexOf(node.name) !== names.lastIndexOf(node.name) ? `${node.department} · ${node.name}` : node.name,
  }));
}

const SearchIcon = ({ size = 24, strokeWidth = 1.5 }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} aria-hidden="true" className="shrink-0">
    <path d="M17 17L21 21" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M19 11C19 6.58172 15.4183 3 11 3C6.58172 3 3 6.58172 3 11C3 15.4183 6.58172 19 11 19C15.4183 19 19 15.4183 19 11Z" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const ClockIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" className="size-4 shrink-0 text-neutral-400">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const ArrowIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" className="size-4 shrink-0">
    <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const Spinner = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="size-4 shrink-0 animate-spin text-neutral-400">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

const VARIANTS = {
  // The header's full-width search panel (desktop and phone).
  panel: {
    form: "flex flex-1 items-center gap-x-1",
    icon: { size: 26, strokeWidth: 1 },
    input: "w-full !border-none bg-transparent pl-2 pr-2 py-2 text-sm/6 !ring-0 focus-visible:outline-none",
    list: "mt-2 max-h-[min(65vh,34rem)] overflow-y-auto overscroll-contain border-t border-neutral-200 pt-2 pb-1 dark:border-neutral-700",
  },
  // The search field inside the mobile menu drawer.
  drawer: {
    form: "flex items-center gap-x-2.5 rounded-xl bg-neutral-50 px-3 py-3 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-200",
    icon: { size: 24, strokeWidth: 1.5 },
    input: "w-full border-none bg-transparent text-sm placeholder:text-sm placeholder:leading-5 focus:ring-0 focus:outline-hidden",
    list: "mt-2 max-h-[60vh] overflow-y-auto overscroll-contain rounded-xl border border-neutral-200 bg-white p-1 dark:border-neutral-700 dark:bg-neutral-900",
  },
};

export default function ProductAutocomplete({
  variant = "panel",
  inputRef,
  onNavigate,
  trailing = null,
  placeholder = "Search clothing",
  label = "Search clothing",
}) {
  const look = VARIANTS[variant] ?? VARIANTS.panel;
  const navigate = useNavigate();
  const id = useId();
  const listboxId = `${id}-listbox`;
  const optionId = (index) => `${id}-option-${index}`;
  const ownInputRef = useRef(null);
  const input = inputRef ?? ownInputRef;
  const containerRef = useRef(null);

  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recent, setRecent] = useState(readRecentSearches);

  const departments = useAppSelector(selectCategoriesRail).items;
  const popular = useMemo(() => popularCategories(departments ?? []), [departments]);
  const { query, status, data, previous, retry } = useSearchSuggestions(text);

  const shown = data ?? previous;
  const noResults = status === "success" && data.total === 0 && data.categories.length === 0;
  // The server says which spellings matched ("Trousers" for "pants"); an
  // older backend does not, so fall back to the typed words.
  const words = shown?.search?.highlight?.length ? shown.search.highlight : query ? query.split(" ") : [];
  // How the words were read, as large shops say it: a spelling fix, or the
  // closest results when nothing matched every word.
  const reading = status === "error" || noResults ? null : shown?.search;
  const readingNote = reading?.relaxedQuery
    ? { lead: `No exact match for “${reading.query}”.`, query: reading.relaxedQuery }
    : reading?.correctedQuery
      ? { lead: null, query: reading.correctedQuery }
      : null;

  // Sections in display order; options are numbered across sections for the arrow keys.
  const sections = [];
  if (status === "idle") {
    if (recent.length) {
      sections.push({ key: "recent", title: "Recent searches", options: recent.map((term) => ({ kind: "recent", key: `recent:${term}`, term })) });
    }
    if (popular.length) {
      sections.push({ key: "popular", title: "Popular categories", chips: true, options: popular.map((c) => ({ kind: "category", key: `popular:${c.slug}`, slug: c.slug, label: c.label })) });
    }
  } else if (noResults) {
    if (popular.length) {
      sections.push({ key: "popular", title: "Browse instead", chips: true, options: popular.map((c) => ({ kind: "category", key: `popular:${c.slug}`, slug: c.slug, label: c.label })) });
    }
  } else if (shown) {
    if (shown.categories.length) {
      sections.push({
        key: "categories",
        title: "Categories",
        options: shown.categories.map((c) => ({ kind: "category", key: `category:${c.slug}`, slug: c.slug, label: c.name, path: c.path, count: c.productCount })),
      });
    }
    if (shown.products.length) {
      sections.push({ key: "products", title: "Products", options: shown.products.map((product) => ({ kind: "product", key: `product:${product.id}`, product })) });
    }
  }
  if (status !== "idle" && !noResults && status !== "error") {
    sections.push({ key: "all", label: "All results", options: [{ kind: "all", key: "all", total: data?.total ?? null }] });
  }

  let counter = 0;
  for (const section of sections) {
    for (const option of section.options) option.index = counter++;
  }
  const options = sections.flatMap((section) => section.options);
  const activeOption = activeIndex >= 0 && activeIndex < options.length ? options[activeIndex] : null;
  const showList = open && (status !== "idle" || sections.length > 0);

  const close = () => {
    setOpen(false);
    setActiveIndex(-1);
  };

  const go = (path) => {
    close();
    input.current?.blur();
    navigate(path);
    onNavigate?.();
  };

  // Remember what was typed when the shopper picks a suggestion from it.
  const rememberQuery = () => {
    if (status !== "idle") setRecent(saveRecentSearch(text));
  };

  const search = (term) => {
    const clean = String(term ?? "").trim().replace(/\s+/g, " ");
    if (!clean) return;
    setText(clean);
    setRecent(saveRecentSearch(clean));
    go(`/shop?search=${encodeURIComponent(clean)}`);
  };

  const select = (option) => {
    if (option.kind === "recent") return search(option.term);
    if (option.kind === "all") return search(text);
    rememberQuery();
    if (option.kind === "category") return go(`/shop?category=${encodeURIComponent(option.slug)}`);
    return go(`/products/${encodeURIComponent(option.product.slug || option.product.id)}`);
  };

  const highlight = (index) => {
    setActiveIndex(index);
    if (index >= 0) document.getElementById(optionId(index))?.scrollIntoView({ block: "nearest" });
  };

  const removeRecent = (term) => {
    setRecent(removeRecentSearch(term));
    setActiveIndex(-1);
  };

  const onKeyDown = (event) => {
    const count = options.length;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (!open) {
          setOpen(true);
          return undefined;
        }
        // Past the last option the highlight returns to the input, as in most search boxes.
        if (count) highlight(activeIndex + 1 >= count ? -1 : activeIndex + 1);
        return undefined;
      case "ArrowUp":
        event.preventDefault();
        if (count && open) highlight(activeIndex <= -1 ? count - 1 : activeIndex - 1);
        return undefined;
      case "Enter":
        // With nothing highlighted the form submits and searches everything.
        if (open && activeOption) {
          event.preventDefault();
          select(activeOption);
        }
        return undefined;
      case "Escape":
        // First Escape closes the list; with an empty box (or a second Escape)
        // it bubbles up and the header closes the search panel.
        if (open && (text || activeOption)) {
          event.stopPropagation();
          close();
        }
        return undefined;
      case "Tab":
        close();
        return undefined;
      case "Delete":
        if (event.shiftKey && activeOption?.kind === "recent") {
          event.preventDefault();
          removeRecent(activeOption.term);
        }
        return undefined;
      default:
        return undefined;
    }
  };

  const onBlur = (event) => {
    if (!containerRef.current?.contains(event.relatedTarget)) close();
  };

  let announcement = "";
  if (open && status === "success") {
    announcement = noResults
      ? `No results for ${text.trim()}.`
      : `${readingNote ? `Showing results for ${readingNote.query}. ` : ""}${options.length - 1} suggestions. Use the up and down arrows to browse.`;
  } else if (open && status === "error") {
    announcement = "Suggestions are unavailable. Press Enter to search.";
  }

  // Keeps focus in the input when an option or button is clicked.
  const keepFocus = (event) => event.preventDefault();

  const optionClass = (option, extra = "") =>
    `${extra} cursor-pointer ${option.index === activeIndex ? "bg-neutral-100 dark:bg-neutral-800" : "hover:bg-neutral-50 dark:hover:bg-neutral-800/60"}`;

  const renderOption = (option, section) => {
    const common = {
      id: optionId(option.index),
      role: "option",
      "aria-selected": option.index === activeIndex,
      onMouseDown: keepFocus,
      onClick: () => select(option),
    };

    if (section.chips) {
      return (
        <li key={option.key} {...common} className={optionClass(option, "rounded-full border border-neutral-200 px-3 py-1.5 text-sm text-neutral-700 dark:border-neutral-700 dark:text-neutral-200")}>
          {option.label}
        </li>
      );
    }

    if (option.kind === "recent") {
      return (
        <li key={option.key} {...common} className={optionClass(option, "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm")}>
          <ClockIcon />
          <span className="min-w-0 flex-1 truncate">{option.term}</span>
          <button
            type="button"
            tabIndex={-1}
            aria-label={`Remove ${option.term} from recent searches`}
            onMouseDown={keepFocus}
            onClick={(event) => {
              event.stopPropagation();
              removeRecent(option.term);
            }}
            className="rounded-full p-1 text-neutral-400 opacity-60 hover:bg-neutral-200 hover:text-neutral-700 group-hover:opacity-100 dark:hover:bg-neutral-700 dark:hover:text-neutral-200"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" className="size-3.5">
              <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
            </svg>
          </button>
        </li>
      );
    }

    if (option.kind === "category") {
      return (
        <li key={option.key} {...common} className={optionClass(option, "flex items-center gap-3 rounded-lg px-3 py-2 text-sm")}>
          <span className="text-neutral-400"><SearchIcon size={16} /></span>
          <span className="min-w-0 flex-1 truncate">
            <Highlight text={option.label} words={words} />
            {option.path?.length > 0 && (
              <span className="text-neutral-500 dark:text-neutral-400"> in {option.path.join(" › ")}</span>
            )}
          </span>
          {option.count != null && <span className="shrink-0 text-xs text-neutral-400">{styles(option.count)}</span>}
        </li>
      );
    }

    if (option.kind === "product") {
      const { product } = option;
      const src = productImageSources(product.image)?.card ?? product.image;
      return (
        <li key={option.key} {...common} className={optionClass(option, "flex items-center gap-3 rounded-lg px-3 py-2")}>
          <span className="h-[3.75rem] w-12 shrink-0 overflow-hidden rounded-md bg-neutral-100 dark:bg-neutral-800">
            {src && <img src={src} alt="" width="48" height="60" decoding="async" className="h-full w-full object-cover" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm text-neutral-900 dark:text-neutral-100">
              <Highlight text={product.name} words={words} />
            </span>
            {product.category && <span className="block truncate text-xs text-neutral-500 dark:text-neutral-400">{product.category}</span>}
          </span>
          {product.price != null && <span className="shrink-0 text-sm font-medium text-neutral-900 dark:text-neutral-100">{formatInrShort(product.price)}</span>}
        </li>
      );
    }

    // "See all results"
    return (
      <li key={option.key} {...common} className={optionClass(option, "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium")}>
        <span className="text-neutral-500"><SearchIcon size={16} /></span>
        <span className="min-w-0 flex-1 truncate">
          {option.total === 1
            ? `See 1 result for “${text.trim()}”`
            : option.total
              ? `See all ${option.total} results for “${text.trim()}”`
              : `Search for “${text.trim()}”`}
        </span>
        <ArrowIcon />
      </li>
    );
  };

  return (
    <div ref={containerRef} className="relative" onBlur={onBlur}>
      <form
        role="search"
        className={look.form}
        onSubmit={(event) => {
          event.preventDefault();
          search(text);
        }}
      >
        <SearchIcon {...look.icon} />
        <input
          ref={input}
          type="text"
          name="q"
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listboxId}
          aria-activedescendant={showList && activeOption ? optionId(activeIndex) : undefined}
          placeholder={placeholder}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActiveIndex(-1);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
            setRecent(readRecentSearches());
          }}
          onKeyDown={onKeyDown}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          maxLength={100}
          className={look.input}
        />
        {status === "loading" && open && <Spinner />}
        {trailing}
      </form>

      {showList && (
        <div className={look.list}>
          {status === "loading" && !previous && (
            <div aria-hidden="true" className="space-y-1 px-3 py-1">
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex items-center gap-3 py-1.5">
                  <div className="h-[3.75rem] w-12 animate-pulse rounded-md bg-neutral-100 dark:bg-neutral-800" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-3/5 animate-pulse rounded bg-neutral-100 dark:bg-neutral-800" />
                    <div className="h-3 w-2/5 animate-pulse rounded bg-neutral-100 dark:bg-neutral-800" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {status === "error" && (
            <div className="px-3 py-3 text-sm text-neutral-600 dark:text-neutral-300">
              <p>Suggestions aren’t available right now. Press Enter to search all products.</p>
              <button type="button" onMouseDown={keepFocus} onClick={retry} className="mt-2 font-medium text-neutral-900 underline underline-offset-4 dark:text-white">
                Try again
              </button>
            </div>
          )}

          {noResults && (
            <div className="px-3 pt-2 pb-1 text-sm">
              <p className="font-medium text-neutral-900 dark:text-white">No results for “{text.trim()}”</p>
              <p className="mt-1 text-neutral-500 dark:text-neutral-400">Check the spelling, or try a broader word such as “shirt” or “bag”.</p>
            </div>
          )}

          {readingNote && (
            <p className="px-3 pt-1 pb-1.5 text-xs text-neutral-500 dark:text-neutral-400">
              {readingNote.lead && <>{readingNote.lead} </>}Showing results for{" "}
              <span className="font-medium text-neutral-900 dark:text-white">“{readingNote.query}”</span>
            </p>
          )}

          {options.length > 0 && (
            <ul id={listboxId} role="listbox" aria-label="Search suggestions" className={status === "loading" ? "opacity-60 transition-opacity" : ""}>
              {sections.map((section) => {
                const headingId = `${id}-${section.key}-heading`;
                return (
                  <li key={section.key} role="presentation" className="py-1">
                    {section.title && (
                      <div id={headingId} aria-hidden="true" className="flex items-center justify-between px-3 pt-1 pb-1.5 text-xs font-medium tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
                        {section.title}
                      </div>
                    )}
                    <ul
                      role="group"
                      aria-labelledby={section.title ? headingId : undefined}
                      aria-label={section.title ? undefined : section.label}
                      className={section.chips ? "flex flex-wrap gap-2 px-3 pb-1" : ""}
                    >
                      {section.options.map((option) => renderOption(option, section))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          )}

          {status === "idle" && recent.length > 0 && (
            <div className="px-3 pt-1 pb-1">
              <button
                type="button"
                onMouseDown={keepFocus}
                onClick={() => {
                  setRecent(clearRecentSearches());
                  setActiveIndex(-1);
                }}
                className="text-xs font-medium text-neutral-500 underline underline-offset-4 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
              >
                Clear recent searches
              </button>
            </div>
          )}
        </div>
      )}

      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </div>
  );
}
