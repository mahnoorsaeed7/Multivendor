import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { getProducts, getPublicEvents, placeBid } from "../api.js";

export const initialProductsState = {
  items: [],
  events: [],
  status: "idle",
  error: null,
  lastFetchedAt: null,
};

export const fetchCatalogue = createAsyncThunk(
  "products/fetchCatalogue",
  async (_arg, { rejectWithValue }) => {
    try {
      const [products, events] = await Promise.all([
        getProducts(),
        getPublicEvents().catch(() => []),
      ]);
      return {
        items: Array.isArray(products) ? products : [],
        events: Array.isArray(events) ? events : [],
        fetchedAt: new Date().toISOString(),
      };
    } catch (error) {
      return rejectWithValue(error?.message || "Failed to load products");
    }
  },
  {
    condition: (arg, { getState }) => {
      if (arg && typeof arg === "object" && arg.force) return true;
      const { products } = getState() || {};
      if (!products) return true;
      return products.status !== "loading";
    },
  }
);

export const submitProductBid = createAsyncThunk(
  "products/submitBid",
  async ({ productId, amount }, { rejectWithValue }) => {
    try {
      const result = await placeBid(productId, amount);
      return {
        productId,
        currentBid: result.currentBid,
        bidCount: result.bidCount,
        auctionEndTime: result.auctionEndTime,
      };
    } catch (error) {
      return rejectWithValue(error?.message || "Could not place bid");
    }
  }
);

const productsSlice = createSlice({
  name: "products",
  initialState: initialProductsState,
  reducers: {
    applyAuctionBid: (state, action) => {
      const { productId, currentBid, bidCount, auctionEndTime } = action.payload || {};
      const target = state.items.find((item) => item._id === productId);
      if (target) {
        if (currentBid !== undefined) target.currentBid = currentBid;
        if (bidCount !== undefined) target.bidCount = bidCount;
        if (auctionEndTime !== undefined) target.auctionEndTime = auctionEndTime;
      }
    },
    upsertCatalogProduct: (state, action) => {
      const product = action.payload;
      if (!product?._id) return;
      if (product.status && product.status !== "active") {
        state.items = state.items.filter((item) => item._id !== product._id);
        return;
      }
      const idx = state.items.findIndex((item) => item._id === product._id);
      if (idx >= 0) {
        state.items[idx] = { ...state.items[idx], ...product };
      } else {
        state.items.unshift(product);
      }
    },
    archiveCatalogProduct: (state, action) => {
      const productId = action.payload;
      state.items = state.items.filter((item) => item._id !== productId);
    },
    clearCatalogueError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCatalogue.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(fetchCatalogue.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.error = null;
        state.items = action.payload.items;
        state.events = action.payload.events;
        state.lastFetchedAt = action.payload.fetchedAt;
      })
      .addCase(fetchCatalogue.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload || action.error?.message || "Failed to load products";
      })
      .addCase(submitProductBid.fulfilled, (state, action) => {
        const { productId, currentBid, bidCount, auctionEndTime } = action.payload;
        const target = state.items.find((item) => item._id === productId);
        if (target) {
          target.currentBid = currentBid;
          target.bidCount = bidCount;
          if (auctionEndTime) target.auctionEndTime = auctionEndTime;
        }
      });
  },
});

export const {
  applyAuctionBid,
  upsertCatalogProduct,
  archiveCatalogProduct,
  clearCatalogueError,
} = productsSlice.actions;

export const selectCatalogueItems = (state) => state.products.items;
export const selectCatalogueEvents = (state) => state.products.events;
export const selectCatalogueStatus = (state) => state.products.status;
export const selectCatalogueError = (state) => state.products.error;

export default productsSlice.reducer;
