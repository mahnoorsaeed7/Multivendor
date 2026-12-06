import { configureStore } from "@reduxjs/toolkit";
import productsReducer from "./productsSlice.js";

export const createAppStore = (preloadedState) =>
  configureStore({
    reducer: {
      products: productsReducer,
    },
    preloadedState,
  });

export const store = createAppStore();

export default store;
