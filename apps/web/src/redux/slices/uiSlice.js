import { createSlice } from "@reduxjs/toolkit";
import { savedTheme, showTheme } from "../../utils/theme";

const initialState = {
  theme: savedTheme() || "light",
  quickViewProduct: null,
  isQuickViewOpen: false,
  isSearchOpen: false,
  isMobileMenuOpen: false,
};

export const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    setTheme: (state, action) => {
      state.theme = action.payload;
      showTheme(state.theme);
    },
    toggleTheme: (state) => {
      state.theme = state.theme === "light" ? "dark" : "light";
      showTheme(state.theme);
    },
    openQuickView: (state, action) => {
      state.quickViewProduct = action.payload;
      state.isQuickViewOpen = true;
    },
    closeQuickView: (state) => {
      state.isQuickViewOpen = false;
    },
    setSearchOpen: (state, action) => {
      state.isSearchOpen = Boolean(action.payload);
    },
    setMobileMenuOpen: (state, action) => {
      state.isMobileMenuOpen = Boolean(action.payload);
    },
  },
});

export const {
  setTheme,
  toggleTheme,
  openQuickView,
  closeQuickView,
  setSearchOpen,
  setMobileMenuOpen,
} = uiSlice.actions;

export const selectTheme = (state) => state.ui.theme;
export const selectQuickViewProduct = (state) => state.ui.quickViewProduct;
export const selectIsQuickViewOpen = (state) => state.ui.isQuickViewOpen;
export const selectIsSearchOpen = (state) => state.ui.isSearchOpen;
export const selectIsMobileMenuOpen = (state) => state.ui.isMobileMenuOpen;

export default uiSlice.reducer;
