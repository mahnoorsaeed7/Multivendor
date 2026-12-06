const API_URL = (import.meta.env?.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");

export const apiFetch = async (endpoint, options = {}) => {
  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const response = await fetch(`${API_URL}${cleanEndpoint}`, {
    credentials: "include",
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...options.headers,
    },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || `Request failed with status ${response.status}`);
  return data;
};

const toQueryString = (params = {}) => {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      qs.set(key, String(value).trim());
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
};

export const getProducts = async () => (await apiFetch("/api/products")).data;
export const getProductById = async (id) => (await apiFetch(`/api/products/${id}`)).data;
export const getCart = () => apiFetch("/api/cart");
export const getCartItems = (productId, quantity = 1) =>
  apiFetch("/api/cart/items", { method: "POST", body: JSON.stringify({ productId, quantity }) });
export const updateCartItems = (productId, quantity) =>
  apiFetch(`/api/cart/items/${productId}`, { method: "PATCH", body: JSON.stringify({ quantity }) });
export const deleteItem = (productId) =>
  apiFetch(`/api/cart/items/${productId}`, { method: "DELETE" });
export const clearCart = () => apiFetch("/api/cart", { method: "DELETE" });
export const createOrder = async (payload = {}) =>
  (await apiFetch("/api/orders", { method: "POST", body: JSON.stringify(payload) })).data;
export const getMyOrders = async () => (await apiFetch("/api/orders")).data;
export const getMyOrderById = async (id) => (await apiFetch(`/api/orders/${id}`)).data;
export const createPaymentSession = async (orderId) =>
  (await apiFetch(`/api/payments/${orderId}`, { method: "POST" })).data;
export const getPaymentStatus = async (tracker) =>
  (await apiFetch(`/api/payments/status/${encodeURIComponent(tracker)}`)).data;
export const getProfile = async () => (await apiFetch("/api/profile")).data;
export const updateProfile = async (payload) =>
  (await apiFetch("/api/profile", { method: "PATCH", body: JSON.stringify(payload) })).data;
export const addAddress = async (payload) =>
  (await apiFetch("/api/profile/addresses", { method: "POST", body: JSON.stringify(payload) })).data;
export const deleteAddress = async (id) =>
  (await apiFetch(`/api/profile/addresses/${id}`, { method: "DELETE" })).data;
export const getWishlist = async () => (await apiFetch("/api/profile/wishlist")).data;
export const toggleWishlistApi = async (id) =>
  (await apiFetch(`/api/profile/wishlist/${id}`, { method: "PUT" })).data;
export const placeBid = async (id, amount) =>
  (await apiFetch(`/api/products/${id}/bids`, { method: "POST", body: JSON.stringify({ amount }) })).data;
export const getProductReviews = async (id) =>
  (await apiFetch(`/api/products/${id}/reviews`)).data;
export const createReview = async (payload) =>
  (await apiFetch("/api/reviews", { method: "POST", body: JSON.stringify(payload) })).data;
export const reportReviewApi = async (id, reason = "") =>
  (await apiFetch(`/api/reviews/${id}/report`, { method: "POST", body: JSON.stringify({ reason }) })).data;
export const becomeSeller = async (payload) =>
  (await apiFetch("/api/become-seller", { method: "POST", body: JSON.stringify(payload) })).data;
export const getSellerDashboard = async () => (await apiFetch("/api/seller/dashboard")).data;
export const createCoupon = async (payload) =>
  (await apiFetch("/api/seller/coupons", { method: "POST", body: JSON.stringify(payload) })).data;
export const deleteCoupon = async (id) =>
  apiFetch(`/api/seller/coupons/${id}`, { method: "DELETE" });
export const createEvent = async (payload) =>
  (await apiFetch("/api/seller/events", { method: "POST", body: JSON.stringify(payload) })).data;
export const deleteEvent = async (id) =>
  apiFetch(`/api/seller/events/${id}`, { method: "DELETE" });
export const requestWithdrawal = async (payload) =>
  (await apiFetch("/api/seller/withdrawals", { method: "POST", body: JSON.stringify(payload) })).data;
export const getMessages = async () => (await apiFetch("/api/conversations")).data;
export const getConversationMessages = async (id) =>
  (await apiFetch(`/api/conversations/${id}/messages`)).data;
export const sendMessage = async (id, text) =>
  (await apiFetch(`/api/conversations/${id}/messages`, { method: "POST", body: JSON.stringify({ text }) })).data;
export const startConversation = async (sellerId, productId) =>
  (await apiFetch("/api/conversations", { method: "POST", body: JSON.stringify({ sellerId, productId }) })).data;

export const getSellerConversionPreview = async () =>
  (await apiFetch("/api/profile/seller-conversion/preview")).data;
export const convertSellerToBuyer = async (payload) =>
  (await apiFetch("/api/profile/seller-conversion", { method: "POST", body: JSON.stringify(payload) })).data;

export const getAdminDashboard = async () => (await apiFetch("/api/admin/dashboard")).data;
export const getAdminUsers = async (params) =>
  (await apiFetch(`/api/admin/users${toQueryString(params)}`)).data;
export const updateUserRole = async (id, role, reason = "") =>
  (await apiFetch(`/api/admin/users/${id}/role`, { method: "PATCH", body: JSON.stringify({ role, reason }) })).data;
export const updateUserStatus = async (id, accountStatus, reason = "") =>
  (await apiFetch(`/api/admin/users/${id}/status`, { method: "PATCH", body: JSON.stringify({ accountStatus, reason }) })).data;
export const getAdminSellerConversionPreview = async (id) =>
  (await apiFetch(`/api/admin/users/${id}/conversion-preview`)).data;
export const convertSellerToBuyerAdmin = async (id, payload) =>
  (await apiFetch(`/api/admin/users/${id}/convert-to-buyer`, { method: "POST", body: JSON.stringify(payload) })).data;
export const getAdminProducts = async (params) =>
  (await apiFetch(`/api/admin/products${toQueryString(params)}`)).data;
export const archiveAdminProduct = async (id, reason = "") =>
  (await apiFetch(`/api/admin/products/${id}`, { method: "DELETE", body: JSON.stringify({ reason }) })).data;
export const moderateAdminProduct = async (id, action, reason = "") =>
  (await apiFetch(`/api/admin/products/${id}/moderate`, { method: "PATCH", body: JSON.stringify({ action, reason }) })).data;
export const getAdminOrders = async (params) =>
  (await apiFetch(`/api/admin/orders${toQueryString(params)}`)).data;
export const getAdminWithdrawals = async (params) =>
  (await apiFetch(`/api/admin/withdrawals${toQueryString(params)}`)).data;
export const updateWithdrawalAdmin = async (id, status, adminNote = "", payoutReference = "") =>
  (await apiFetch(`/api/admin/withdrawals/${id}`, { method: "PATCH", body: JSON.stringify({ status, adminNote, payoutReference }) })).data;
export const getAdminCoupons = async () => (await apiFetch("/api/admin/coupons")).data;
export const moderateAdminCoupon = async (id, isActive, reason = "") =>
  (await apiFetch(`/api/admin/coupons/${id}`, { method: "PATCH", body: JSON.stringify({ isActive, reason }) })).data;
export const getAdminEvents = async () => (await apiFetch("/api/admin/events")).data;
export const moderateAdminEvent = async (id, isActive, reason = "") =>
  (await apiFetch(`/api/admin/events/${id}`, { method: "PATCH", body: JSON.stringify({ isActive, reason }) })).data;
export const getAdminReviews = async (params) =>
  (await apiFetch(`/api/admin/reviews${toQueryString(params)}`)).data;
export const moderateAdminReview = async (id, status, reason = "") =>
  (await apiFetch(`/api/admin/reviews/${id}`, { method: "PATCH", body: JSON.stringify({ status, reason }) })).data;
export const getAdminAuditLogs = async (params) =>
  (await apiFetch(`/api/admin/audit-logs${toQueryString(params)}`)).data;

export const createProduct = async (payload) =>
  (await apiFetch("/api/products", { method: "POST", body: JSON.stringify(payload) })).data;
export const updateProduct = async (id, payload) =>
  (await apiFetch(`/api/products/${id}`, { method: "PATCH", body: JSON.stringify(payload) })).data;
export const updateSellerOrder = async (id, status) =>
  (await apiFetch(`/api/orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) })).data;

export const getPublicEvents = async () => (await apiFetch("/api/events")).data;
export const previewCoupon = async (couponCode) =>
  (await apiFetch("/api/coupons/preview", { method: "POST", body: JSON.stringify({ couponCode }) })).data;
export const toggleFollowVendorApi = async (sellerId) =>
  (await apiFetch(`/api/profile/follow/${sellerId}`, { method: "PUT" })).data;
export const getMyCategories = async () => (await apiFetch("/api/products/my/categories")).data;
export const getSellerApplications = async () =>
  (await apiFetch("/api/admin/seller-applications")).data;
export const reviewSellerApplication = async (userId, decision, reason = "") =>
  (await apiFetch(`/api/admin/seller-applications/${userId}`, { method: "PATCH", body: JSON.stringify({ decision, reason }) })).data;
