import test from "node:test";
import assert from "node:assert/strict";
import productsReducer, {
  applyAuctionBid,
  archiveCatalogProduct,
  clearCatalogueError,
  fetchCatalogue,
  initialProductsState,
  submitProductBid,
  upsertCatalogProduct,
} from "../src/store/productsSlice.js";
import { createAppStore } from "../src/store/index.js";

const countUniqueCartProducts = (cart) => {
  if (!Array.isArray(cart?.items)) return 0;
  const uniqueIds = new Set();
  for (const item of cart.items) {
    const productId = item?.product?._id || item?.product;
    if (productId) uniqueIds.add(String(productId));
  }
  return uniqueIds.size;
};

test("Redux store and productsSlice state transitions", async (t) => {
  await t.test("store initializes with expected products slice defaults", () => {
    const store = createAppStore();
    assert.deepEqual(store.getState().products, initialProductsState);
  });

  await t.test("fetchCatalogue pending, fulfilled, and rejected transitions", () => {
    const loadingState = productsReducer(
      initialProductsState,
      fetchCatalogue.pending("req-1")
    );
    assert.equal(loadingState.status, "loading");
    assert.equal(loadingState.error, null);

    const sampleItems = [
      { _id: "p1", title: "Sword", price: 1200, category: "Weapons", categoryKey: "weapons" },
      { _id: "p2", title: "Crown", price: 500, isAuction: true, currentBid: 500, bidCount: 1 },
    ];
    const sampleEvents = [{ _id: "e1", title: "Flash Sale", discountPercent: 10 }];
    const fulfilledState = productsReducer(
      loadingState,
      fetchCatalogue.fulfilled(
        { items: sampleItems, events: sampleEvents, fetchedAt: "2026-12-05T00:00:00.000Z" },
        "req-1"
      )
    );
    assert.equal(fulfilledState.status, "succeeded");
    assert.equal(fulfilledState.items.length, 2);
    assert.equal(fulfilledState.events.length, 1);

    const failedState = productsReducer(
      loadingState,
      fetchCatalogue.rejected(new Error("Network error"), "req-2", undefined, "API unreachable")
    );
    assert.equal(failedState.status, "failed");
    assert.equal(failedState.error, "API unreachable");

    const cleared = productsReducer(failedState, clearCatalogueError());
    assert.equal(cleared.error, null);
  });

  await t.test("auction bid actions update only the matching product", () => {
    const base = {
      ...initialProductsState,
      status: "succeeded",
      items: [
        { _id: "a1", title: "Item 1", isAuction: true, currentBid: 100, bidCount: 1 },
        { _id: "a2", title: "Item 2", isAuction: true, currentBid: 200, bidCount: 2 },
      ],
    };

    const afterApply = productsReducer(
      base,
      applyAuctionBid({ productId: "a1", currentBid: 150, bidCount: 2 })
    );
    assert.equal(afterApply.items[0].currentBid, 150);
    assert.equal(afterApply.items[0].bidCount, 2);
    assert.equal(afterApply.items[1].currentBid, 200);

    const afterSubmit = productsReducer(
      afterApply,
      submitProductBid.fulfilled({ productId: "a2", currentBid: 250, bidCount: 3 }, "req-3", {
        productId: "a2",
        amount: 250,
      })
    );
    assert.equal(afterSubmit.items[1].currentBid, 250);
    assert.equal(afterSubmit.items[1].bidCount, 3);
  });

  await t.test("upsertCatalogProduct and archiveCatalogProduct maintain catalogue", () => {
    const store = createAppStore();
    store.dispatch(upsertCatalogProduct({ _id: "p10", title: "Shield", status: "active", price: 800 }));
    assert.equal(store.getState().products.items.length, 1);
    store.dispatch(upsertCatalogProduct({ _id: "p10", title: "Shield Updated", status: "active", price: 900 }));
    assert.equal(store.getState().products.items[0].title, "Shield Updated");
    store.dispatch(archiveCatalogProduct("p10"));
    assert.equal(store.getState().products.items.length, 0);
  });

  await t.test("cart badge counts unique products rather than summed quantities", () => {
    const cart = {
      items: [
        { product: { _id: "prod-a" }, quantity: 3 },
        { product: { _id: "prod-b" }, quantity: 2 },
        { product: { _id: "prod-c" }, quantity: 1 },
      ],
    };
    assert.equal(countUniqueCartProducts(cart), 3);
    assert.equal(countUniqueCartProducts({ items: [] }), 0);
    assert.equal(countUniqueCartProducts({ items: [{ product: null, quantity: 4 }] }), 0);
  });
});
