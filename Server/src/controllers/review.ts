import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "../db/db.js";
import { review } from "../models/review.js";
import { order } from "../models/order.js";
import { orderItem } from "../models/orderItem.js";
import redis from "../db/redis.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { user as userTable } from "../models/user.js";

export const getAllReviewOfProduct = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  if (!id) throw new ApiError(400, "Product id is required");

  const reviews = await db
    .select()
    .from(review)
    .leftJoin(userTable, eq(userTable.id, review.userId))
    .where(eq(review.productId, id))
    .orderBy(desc(review.createdAt));

  // Find users who have delivered orders for this product
  const deliveredRows = await db
    .select({ userId: order.userId })
    .from(orderItem)
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .where(
      and(
        eq(orderItem.productId, id),
        inArray(order.status, ["delivered"]),
      ),
    );
  const verifiedBuyers = new Set(deliveredRows.map((r) => r.userId));

  const enriched = reviews.map((row) => ({
    ...row,
    isVerifiedPurchase: row.review.userId
      ? verifiedBuyers.has(row.review.userId)
      : false,
  }));

  res.json(new ApiResponse(200, enriched, "All reviews"));
});

export const createReviewOfProduct = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");
  const { id } = req.params as { id: string };
  if (!id) throw new ApiError(400, "Product id is required");

  const existing = await db
    .select({ id: review.id })
    .from(review)
    .where(and(eq(review.productId, id), eq(review.userId, user.id)));

  if (existing[0]) {
    throw new ApiError(409, "You have already reviewed this product");
  }

  const { comment, rating } = req.body;

  await db.insert(review).values({
    rating,
    comment,
    userId: user.id,
    productId: id,
  });

  await redis.del(`review-summary:${id}`);

  res.json(new ApiResponse(200, null, "Review added"));
});
