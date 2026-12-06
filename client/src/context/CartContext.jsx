import { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from "react";
import { getCart, getCartItems, updateCartItems, deleteItem, clearCart } from "../api.js";
import { useAuth } from "./AuthContext.jsx";
import { useApp } from "./AppContext.jsx";
import { useToast } from "./ToastContext.jsx";

const CartContext = createContext(null);
const emptyCartState = { buyer: null, items: [] };

const normalizeCartData = (data) => {
  const raw = data?.cart || data || {};
  return { buyer: raw.buyer ?? null, items: Array.isArray(raw.items) ? raw.items : [] };
};

export const CartProvider = ({ children }) => {
  const { user, loading: authLoading } = useAuth();
  const { setCartOpen } = useApp();
  const { showToast } = useToast();
  const [cart, setCart] = useState(emptyCartState);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const cartRef = useRef(cart);
  cartRef.current = cart;

  const userId = user?._id || user?.id || null;

  const loadCart = useCallback(async () => {
    if (!userId) {
      setCart(emptyCartState);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      setCart(normalizeCartData(await getCart()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch cart");
      setCart(emptyCartState);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (authLoading) return undefined;
    let active = true;
    if (!userId) {
      setCart(emptyCartState);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    getCart()
      .then((data) => {
        if (active) {
          setCart(normalizeCartData(data));
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setCart(emptyCartState);
          setError(err.message || "Failed to fetch cart");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId, authLoading]);

  const addItem = useCallback(
    async (productId, quantity = 1, options = {}) => {
      const { silent = false } = options;
      const alreadyInCart = (cartRef.current?.items || []).some((item) => {
        const id = item?.product?._id || item?.product;
        return String(id) === String(productId);
      });
      try {
        const data = normalizeCartData(await getCartItems(productId, quantity));
        setCart(data);
        if (!silent) {
          showToast(
            alreadyInCart ? "Cart quantity updated" : "Added to cart",
            "success",
            4000,
            { label: "View Cart", onClick: () => setCartOpen(true) }
          );
        }
        return data;
      } catch (err) {
        if (!silent) {
          showToast(err?.message || "Could not add item to cart", "error");
        }
        throw err;
      }
    },
    [showToast, setCartOpen]
  );

  const updateItem = useCallback(
    async (productId, quantity) => {
      try {
        const data = normalizeCartData(await updateCartItems(productId, quantity));
        setCart(data);
        return data;
      } catch (err) {
        showToast(err?.message || "Could not update cart quantity", "error");
        throw err;
      }
    },
    [showToast]
  );

  const removeItem = useCallback(
    async (productId) => {
      try {
        const data = normalizeCartData(await deleteItem(productId));
        setCart(data);
        showToast("Item removed from cart", "info");
        return data;
      } catch (err) {
        showToast(err?.message || "Could not remove cart item", "error");
        throw err;
      }
    },
    [showToast]
  );

  const emptyCart = useCallback(async () => {
    const data = normalizeCartData(await clearCart());
    setCart(data);
    return data;
  }, []);

  const value = useMemo(
    () => ({
      cart,
      loading,
      error,
      loadCart,
      addItem,
      updateItem,
      removeItem,
      emptyCart,
    }),
    [cart, loading, error, loadCart, addItem, updateItem, removeItem, emptyCart]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider");
  return context;
};
