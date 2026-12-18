import express from "express";
import {
  applyCoupon,
  createCoupon,
  deleteCoupon,
  getActiveCoupons,
  getAllCoupons,
  toggleCoupon,
} from "../controllers/coupon.js";
import { attachUserSession, isUserActive } from "../middleware/auth.js";
import { isAdmin } from "../middleware/role.js";

const router = express.Router();

router.use(attachUserSession, isUserActive);

// Buyer routes
router.get("/active", getActiveCoupons);
router.post("/apply", applyCoupon);

// Admin routes
router.get("/", isAdmin, getAllCoupons);
router.post("/", isAdmin, createCoupon);
router.patch("/:id/toggle", isAdmin, toggleCoupon);
router.delete("/:id", isAdmin, deleteCoupon);

export default router;
