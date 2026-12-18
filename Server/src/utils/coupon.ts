import { eq } from "drizzle-orm";
import { discount } from "../models/discount.js";
import { ApiError } from "./ApiError.js";

/**
 * Validates a coupon code against the given subtotal and returns the coupon
 * row along with the computed discount amount.
 */
export const validateAndComputeCoupon = async (
  dbClient: any,
  rawCode: string,
  subTotal: number,
) => {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    throw new ApiError(400, "Coupon code is required");
  }

  const rows = await dbClient
    .select()
    .from(discount)
    .where(eq(discount.code, code));

  const coupon = rows[0];
  if (!coupon) {
    throw new ApiError(404, "Invalid coupon code");
  }

  if (!coupon.isActive) {
    throw new ApiError(400, "This coupon is no longer active");
  }

  const now = new Date();
  if (coupon.startDate && now < new Date(coupon.startDate)) {
    throw new ApiError(400, "This coupon is not active yet");
  }
  if (coupon.endDate && now > new Date(coupon.endDate)) {
    throw new ApiError(400, "This coupon has expired");
  }

  if (
    coupon.usageLimit !== null &&
    coupon.usageLimit !== undefined &&
    coupon.usedCount >= coupon.usageLimit
  ) {
    throw new ApiError(400, "Coupon usage limit has been reached");
  }

  const minOrder = Number(coupon.minOrderAmount || 0);
  if (subTotal < minOrder) {
    throw new ApiError(
      400,
      `Minimum order amount of ₹${minOrder.toLocaleString("en-IN")} required for this coupon`,
    );
  }

  const rawDiscount =
    coupon.discountType === "percentage"
      ? (subTotal * Number(coupon.value)) / 100
      : Number(coupon.value);

  const discountAmount = Number(Math.min(rawDiscount, subTotal).toFixed(2));

  return {
    coupon,
    discountAmount,
  };
};
