import { desc, eq } from "drizzle-orm";
import { db } from "../db/db.js";
import { discount } from "../models/discount.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { validateAndComputeCoupon } from "../utils/coupon.js";

export const applyCoupon = asyncHandler(async (req, res) => {
  const { code, subTotal } = req.body as { code?: string; subTotal?: number };

  if (!code) {
    throw new ApiError(400, "Coupon code is required");
  }
  if (subTotal === undefined || Number(subTotal) <= 0) {
    throw new ApiError(400, "Valid subtotal is required");
  }

  const { coupon, discountAmount } = await validateAndComputeCoupon(
    db,
    code,
    Number(subTotal),
  );

  return res.json(
    new ApiResponse(
      200,
      {
        coupon: {
          id: coupon.id,
          code: coupon.code,
          description: coupon.description,
          discountType: coupon.discountType,
          value: coupon.value,
          minOrderAmount: coupon.minOrderAmount,
        },
        discountAmount,
      },
      "Coupon applied successfully",
    ),
  );
});

export const getActiveCoupons = asyncHandler(async (_req, res) => {
  const all = await db
    .select()
    .from(discount)
    .where(eq(discount.isActive, true));

  const now = new Date();
  const valid = all.filter((c) => {
    if (c.startDate && now < new Date(c.startDate)) return false;
    if (c.endDate && now > new Date(c.endDate)) return false;
    if (c.usageLimit !== null && c.usedCount >= c.usageLimit) return false;
    return true;
  });

  return res.json(new ApiResponse(200, valid, "Active coupons fetched"));
});

export const getAllCoupons = asyncHandler(async (_req, res) => {
  const coupons = await db.select().from(discount).orderBy(desc(discount.isActive));
  return res.json(new ApiResponse(200, coupons, "All coupons fetched"));
});

export const createCoupon = asyncHandler(async (req, res) => {
  const {
    code,
    description,
    discountType,
    value,
    minOrderAmount,
    startDate,
    endDate,
    usageLimit,
  } = req.body;

  if (!code || !discountType || value === undefined || minOrderAmount === undefined) {
    throw new ApiError(
      400,
      "Code, discountType, value, and minOrderAmount are required",
    );
  }

  const normalizedCode = String(code).trim().toUpperCase();
  if (!["percentage", "flat"].includes(discountType)) {
    throw new ApiError(400, "discountType must be 'percentage' or 'flat'");
  }
  if (Number(value) <= 0) {
    throw new ApiError(400, "Discount value must be greater than 0");
  }
  if (discountType === "percentage" && Number(value) > 100) {
    throw new ApiError(400, "Percentage discount cannot exceed 100%");
  }

  const existing = await db
    .select()
    .from(discount)
    .where(eq(discount.code, normalizedCode));
  if (existing[0]) {
    throw new ApiError(409, "A coupon with this code already exists");
  }

  const [created] = await db
    .insert(discount)
    .values({
      code: normalizedCode,
      description: description || null,
      discountType,
      value: Math.round(Number(value)),
      minOrderAmount: String(Number(minOrderAmount).toFixed(2)),
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
      usageLimit: usageLimit ? Number(usageLimit) : null,
      isActive: true,
    })
    .returning();

  return res
    .status(201)
    .json(new ApiResponse(201, created, "Coupon created successfully"));
});

export const toggleCoupon = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  if (!id) throw new ApiError(400, "Coupon ID is required");

  const existing = await db.select().from(discount).where(eq(discount.id, id));
  if (!existing[0]) throw new ApiError(404, "Coupon not found");

  const [updated] = await db
    .update(discount)
    .set({ isActive: !existing[0].isActive })
    .where(eq(discount.id, id))
    .returning();

  return res.json(
    new ApiResponse(
      200,
      updated,
      `Coupon ${updated?.isActive ? "activated" : "deactivated"}`,
    ),
  );
});

export const deleteCoupon = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  if (!id) throw new ApiError(400, "Coupon ID is required");

  const [deleted] = await db
    .delete(discount)
    .where(eq(discount.id, id))
    .returning();

  if (!deleted) throw new ApiError(404, "Coupon not found");

  return res.json(new ApiResponse(200, deleted, "Coupon deleted"));
});
