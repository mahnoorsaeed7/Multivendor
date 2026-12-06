import express from "express";
import {
  addAddress,
  convertSellerToBuyer,
  deleteAddress,
  getProfile,
  getWishlist,
  previewSellerConversion,
  toggleFollowVendor,
  toggleWishlist,
  updateProfile,
} from "../controllers/accountController.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";

const router = express.Router();
router.use(authenticate);
router.get("/", getProfile);
router.patch("/", updateProfile);
router.post("/addresses", addAddress);
router.delete("/addresses/:addressId", deleteAddress);
router.get("/wishlist", getWishlist);
router.put("/wishlist/:productId", toggleWishlist);
router.put("/follow/:sellerId", toggleFollowVendor);
router.get("/seller-conversion/preview", authorize("seller"), previewSellerConversion);
router.post("/seller-conversion", authorize("seller"), convertSellerToBuyer);

export default router;
