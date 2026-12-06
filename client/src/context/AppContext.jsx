import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { useAuth } from "./AuthContext.jsx";
import { getWishlist, toggleWishlistApi, toggleFollowVendorApi } from "../api.js";
import { useToast } from "./ToastContext.jsx";

const AppContext = createContext(null);

export const AppProvider = ({ children }) => {
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const userId = user?._id || user?.id || null;

  const [wishlist, setWishlist] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("wishlist") || "[]");
    } catch {
      return [];
    }
  });

  const [followedVendors, setFollowedVendors] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("followedVendors") || "[]");
    } catch {
      return [];
    }
  });

  const [cartOpen, setCartOpen] = useState(false);

  useEffect(() => {
    if (!userId) {
      localStorage.setItem("followedVendors", JSON.stringify(followedVendors));
    }
  }, [followedVendors, userId]);

  useEffect(() => {
    if (authLoading) return undefined;
    if (!userId) {
      try {
        setWishlist(JSON.parse(localStorage.getItem("wishlist") || "[]"));
      } catch {
        setWishlist([]);
      }
      try {
        setFollowedVendors(JSON.parse(localStorage.getItem("followedVendors") || "[]"));
      } catch {
        setFollowedVendors([]);
      }
      return undefined;
    }

    if (Array.isArray(user?.followedVendors)) {
      setFollowedVendors(user.followedVendors.map((id) => String(id)));
    }

    let active = true;
    getWishlist()
      .then((products) => {
        if (active) setWishlist(products.map((product) => String(product._id)));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authLoading, userId, user?.followedVendors]);

  useEffect(() => {
    if (!userId) localStorage.setItem("wishlist", JSON.stringify(wishlist));
  }, [wishlist, userId]);

  const toggleWishlist = useCallback(
    async (productId) => {
      const normalizedId = String(productId);
      const wasPresent = wishlist.includes(normalizedId);
      setWishlist((previous) =>
        wasPresent ? previous.filter((id) => id !== normalizedId) : [...previous, normalizedId]
      );
      if (userId) {
        try {
          const response = await toggleWishlistApi(normalizedId);
          setWishlist(response.wishlist.map((id) => String(id)));
        } catch (error) {
          setWishlist((previous) =>
            wasPresent ? [...previous, normalizedId] : previous.filter((id) => id !== normalizedId)
          );
          showToast(error?.message || "Could not update wishlist", "error");
          throw error;
        }
      }
    },
    [wishlist, userId, showToast]
  );

  const isWishlisted = useCallback(
    (productId) => wishlist.includes(String(productId)),
    [wishlist]
  );

  const toggleFollow = useCallback(
    async (vendorId) => {
      const normalizedVendorId = String(vendorId || "");
      if (!normalizedVendorId) return;
      if (userId && String(userId) === normalizedVendorId) {
        showToast("You cannot follow your own store", "error");
        return;
      }

      const wasFollowing = followedVendors.includes(normalizedVendorId);
      setFollowedVendors((previous) =>
        wasFollowing
          ? previous.filter((id) => id !== normalizedVendorId)
          : [...previous, normalizedVendorId]
      );

      if (userId) {
        try {
          const response = await toggleFollowVendorApi(normalizedVendorId);
          setFollowedVendors((response.followedVendors || []).map((id) => String(id)));
        } catch (error) {
          setFollowedVendors((previous) =>
            wasFollowing
              ? [...previous, normalizedVendorId]
              : previous.filter((id) => id !== normalizedVendorId)
          );
          showToast(error?.message || "Could not update follow status", "error");
        }
      }
    },
    [followedVendors, userId, showToast]
  );

  const isFollowing = useCallback(
    (vendorId) => followedVendors.includes(String(vendorId)),
    [followedVendors]
  );

  const value = useMemo(
    () => ({
      wishlist,
      followedVendors,
      toggleWishlist,
      isWishlisted,
      toggleFollow,
      isFollowing,
      cartOpen,
      setCartOpen,
    }),
    [
      wishlist,
      followedVendors,
      toggleWishlist,
      isWishlisted,
      toggleFollow,
      isFollowing,
      cartOpen,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppProvider");
  return context;
};
