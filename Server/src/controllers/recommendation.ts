import {
  and,
  arrayOverlaps,
  asc,
  cosineDistance,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  notInArray,
} from "drizzle-orm";
import { db } from "../db/db.js";
import redis from "../db/redis.js";
import { product, publicProductColumns } from "../models/product.js";
import { userActivity } from "../models/userActivity.js";
import type { actionEnum } from "../types/type.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const ACTION_WEIGHTS: Record<actionEnum, number> = {
  cart: 5,
  wishlist: 3,
  view: 1,
};

const computeWeightedVector = (
  items: Array<{ embedding: number[]; weight: number }>,
): number[] | null => {
  if (items.length === 0) return null;
  const dims = items[0]!.embedding.length;
  const sum = new Array<number>(dims).fill(0);
  let totalWeight = 0;

  for (const { embedding, weight } of items) {
    if (embedding.length !== dims) continue;
    for (let i = 0; i < dims; i++) {
      sum[i]! += embedding[i]! * weight;
    }
    totalWeight += weight;
  }

  if (totalWeight === 0) return null;
  return sum.map((v) => v / totalWeight);
};

export const trackActivity = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { productId, actionType } = req.body as {
    productId: string;
    actionType: actionEnum;
  };

  await db.insert(userActivity).values({
    userId: user.id,
    productId,
    actionType,
  });

  if (actionType === "cart" || actionType === "wishlist") {
    await redis.del(`recommendation:${user.id}`);
  }

  res.json(new ApiResponse(200, null, "success"));
});

export const getRecommendations = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const recommendationsKey = `recommendation:${user.id}`;
  const cached = await redis.get(recommendationsKey);
  if (cached) {
    return res.json(
      new ApiResponse(
        200,
        JSON.parse(cached),
        "Recommendations fetched successfully",
      ),
    );
  }

  const activities = await db
    .select()
    .from(userActivity)
    .where(eq(userActivity.userId, user.id))
    .orderBy(desc(userActivity.createdAt))
    .limit(15);

  const weightByProductId = new Map<string, number>();
  for (const act of activities) {
    if (!act.productId) continue;
    const w = ACTION_WEIGHTS[act.actionType] ?? 1;
    weightByProductId.set(
      act.productId,
      (weightByProductId.get(act.productId) ?? 0) + w,
    );
  }

  const viewedProductIds = Array.from(weightByProductId.keys());

  if (viewedProductIds.length === 0) {
    const fallbackProducts = await db
      .select(publicProductColumns)
      .from(product)
      .where(and(eq(product.isActive, true), gt(product.stock, 0)))
      .orderBy(desc(product.createdAt))
      .limit(5);

    await redis.set(
      recommendationsKey,
      JSON.stringify(fallbackProducts),
      "EX",
      1800,
    );
    return res.json(
      new ApiResponse(200, fallbackProducts, "Fallback recommendations"),
    );
  }

  const interactedProducts = await db
    .select({
      id: product.id,
      category: product.category,
      embedding: product.embedding,
    })
    .from(product)
    .where(inArray(product.id, viewedProductIds));

  const weightedVectors = interactedProducts
    .filter((p): p is typeof p & { embedding: number[] } =>
      Array.isArray(p.embedding) && p.embedding.length > 0,
    )
    .map((p) => ({
      embedding: p.embedding,
      weight: weightByProductId.get(p.id) ?? 1,
    }));

  const userVector = computeWeightedVector(weightedVectors);

  let recommendations;

  if (userVector) {
    const distance = cosineDistance(product.embedding, userVector);
    recommendations = await db
      .select(publicProductColumns)
      .from(product)
      .where(
        and(
          eq(product.isActive, true),
          gt(product.stock, 0),
          isNotNull(product.embedding),
          notInArray(product.id, viewedProductIds),
        ),
      )
      .orderBy(asc(distance))
      .limit(5);
  } else {
    // Graceful SQL fallback if products do not have embeddings backfilled yet
    const userCategories = [
      ...new Set(interactedProducts.flatMap((p) => p.category || [])),
    ];

    recommendations = await db
      .select(publicProductColumns)
      .from(product)
      .where(
        and(
          eq(product.isActive, true),
          gt(product.stock, 0),
          notInArray(product.id, viewedProductIds),
          ...(userCategories.length > 0
            ? [arrayOverlaps(product.category, userCategories)]
            : []),
        ),
      )
      .orderBy(desc(product.createdAt))
      .limit(5);
  }

  await redis.set(
    recommendationsKey,
    JSON.stringify(recommendations),
    "EX",
    1800,
  );

  return res.json(
    new ApiResponse(
      200,
      recommendations,
      "Recommendations fetched successfully",
    ),
  );
});
