import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import productsApi from "../../services/productsApi";
import { stockedCategoryTree, toCardProducts } from "../../utils/productAdapter";

// Filter state plus the home page's product rails.
//
// The rails are separate keys rather than one shared `items` array on purpose:
// three sections show three different queries, and a single array would mean
// whichever request landed last overwrote the other two.

// Every rail loads and fails the same way, so they share one shape.
const emptyRail = { items: [], status: "idle", error: null };

function railReducers(builder, thunk, key) {
  builder
    .addCase(thunk.pending, (state) => {
      state[key].status = "loading";
      state[key].error = null;
    })
    .addCase(thunk.fulfilled, (state, action) => {
      state[key].status = "succeeded";
      state[key].items = action.payload;
    })
    .addCase(thunk.rejected, (state, action) => {
      state[key].status = "failed";
      // Items are left alone. If a refetch fails, showing the products that
      // are already on screen beats replacing them with an error.
      state[key].error = action.payload ?? "We’re having trouble loading this content.";
    });
}

/**
 * The curated rail. Returns nothing until products are flagged `isFeatured` in
 * the database — the section falls back to newest so a fresh install does not
 * render an empty band where a slider should be.
 */
export const fetchFeaturedProducts = createAsyncThunk(
  "products/fetchFeatured",
  async ({ limit = 8 } = {}, { rejectWithValue }) => {
    try {
      const response = await productsApi.listFeatured({ limit });

      if (response.items?.length) {
        return toCardProducts(response.items);
      }

      const fallback = await productsApi.listNewest({ limit });
      return toCardProducts(fallback.items);
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

export const fetchNewArrivals = createAsyncThunk(
  "products/fetchNewArrivals",
  async ({ limit = 12 } = {}, { rejectWithValue }) => {
    try {
      const response = await productsApi.listNewest({ limit });
      return toCardProducts(response.items);
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

/**
 * The large-product slider. Its card renders three thumbnails per product, but
 * the list endpoint returns only one image per row (`take: 1`), so each product
 * is fetched in full by slug.
 *
 * That is N+1 requests, which is why the limit is small and deliberate. The
 * alternative — widening the list endpoint's image include for every caller —
 * would slow down the rails that only ever show one image.
 */
export const fetchShowcaseProducts = createAsyncThunk(
  "products/fetchShowcase",
  async ({ limit = 4, category } = {}, { rejectWithValue }) => {
    try {
      const response = await productsApi.list({
        limit,
        sort: "newest",
        ...(category ? { category } : {}),
      });

      return toCardProducts(response.items);
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

// Timeouts, dropped connections and 5xx are worth retrying; a 4xx is not.
function isTransient(err) {
  const status = err?.response?.status;
  return !status || status >= 500;
}

// The header's Men/Women menus come from this request, and it is only made
// once (while the rail is "idle"). A sleeping backend (Render's free tier
// takes 30s+ to wake) used to time it out and leave the menus empty until a
// full reload, so give it more time and a few tries.
const CATEGORY_ATTEMPTS = 3;

export const fetchCategories = createAsyncThunk(
  "products/fetchCategories",
  async (_, { rejectWithValue }) => {
    let lastError;
    for (let attempt = 1; attempt <= CATEGORY_ATTEMPTS; attempt += 1) {
      try {
        const response = await productsApi.listCategories({ timeout: 30000 });
        return stockedCategoryTree(response.data);
      } catch (err) {
        lastError = err;
        if (!isTransient(err) || attempt === CATEGORY_ATTEMPTS) break;
        await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
      }
    }
    return rejectWithValue(lastError?.message);
  }
);

/**
 * The shop grid: one page of the catalogue for the current category,
 * search and filters. The backend filters, sorts and paginates the whole
 * catalogue, so the page shown is exactly the page asked for.
 *
 * dispatch() returns a promise with abort(). Call it when the filters change,
 * or a slow answer to the old ones would replace the products of the new ones.
 */
export const fetchCatalogue = createAsyncThunk(
  "products/fetchCatalogue",
  async (query = {}, { rejectWithValue, signal }) => {
    try {
      const response = await productsApi.list(query, { signal });
      return {
        items: toCardProducts(response.items || []),
        pagination: response.pagination ?? null,
        notice: response.notice ?? null,
        // How the backend read the search words (spelling fixes, dropped words).
        search: response.search ?? null,
      };
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

const initialState = {
  searchQuery: "",
  selectedCategory: "All",
  priceRange: [0, 500],
  sortBy: "featured",

  featured: { ...emptyRail },
  newArrivals: { ...emptyRail },
  showcase: { ...emptyRail },
  categories: { ...emptyRail },

  // The shop grid also keeps its pagination and, for a retired category,
  // the notice explaining why it is empty.
  catalogue: { ...emptyRail, pagination: null, notice: null, search: null },
};

export const productsSlice = createSlice({
  name: "products",
  initialState,
  reducers: {
    setSearchQuery: (state, action) => {
      state.searchQuery = action.payload;
    },
    setSelectedCategory: (state, action) => {
      state.selectedCategory = action.payload;
    },
    setPriceRange: (state, action) => {
      state.priceRange = action.payload;
    },
    setSortBy: (state, action) => {
      state.sortBy = action.payload;
    },
    resetFilters: (state) => {
      state.searchQuery = "";
      state.selectedCategory = "All";
      state.priceRange = [0, 500];
      state.sortBy = "featured";
    },
  },
  extraReducers: (builder) => {
    railReducers(builder, fetchFeaturedProducts, "featured");
    railReducers(builder, fetchNewArrivals, "newArrivals");
    railReducers(builder, fetchShowcaseProducts, "showcase");
    railReducers(builder, fetchCategories, "categories");

    builder
      .addCase(fetchCatalogue.pending, (state) => {
        state.catalogue.status = "loading";
        state.catalogue.error = null;
      })
      .addCase(fetchCatalogue.fulfilled, (state, action) => {
        state.catalogue.status = "succeeded";
        state.catalogue.items = action.payload.items;
        state.catalogue.pagination = action.payload.pagination;
        state.catalogue.notice = action.payload.notice;
        state.catalogue.search = action.payload.search;
      })
      .addCase(fetchCatalogue.rejected, (state, action) => {
        if (action.meta.aborted) return; // the next request has started already
        state.catalogue.status = "failed";
        state.catalogue.error = action.payload ?? "We’re having trouble loading this content.";
      });
  },
});

export const {
  setSearchQuery,
  setSelectedCategory,
  setPriceRange,
  setSortBy,
  resetFilters,
} = productsSlice.actions;

export const selectSearchQuery = (state) => state.products.searchQuery;
export const selectSelectedCategory = (state) => state.products.selectedCategory;
export const selectPriceRange = (state) => state.products.priceRange;
export const selectSortBy = (state) => state.products.sortBy;

export const selectFeaturedRail = (state) => state.products.featured;
export const selectNewArrivalsRail = (state) => state.products.newArrivals;
export const selectShowcaseRail = (state) => state.products.showcase;
export const selectCategoriesRail = (state) => state.products.categories;
export const selectCatalogueRail = (state) => state.products.catalogue;

export default productsSlice.reducer;
