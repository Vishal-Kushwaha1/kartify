import "dotenv/config";
import fs from "fs";
import path from "path";
import { inArray } from "drizzle-orm";
import { db } from "../db/db.js";
import { discount } from "../models/discount.js";
import { product } from "../models/product.js";
import { review } from "../models/review.js";
import { user } from "../models/user.js";

const SHOWCASE_HISTORY_PATH = path.resolve(".seed-showcase-history.json");

const REVIEW_POOL = [
  { rating: 5, comment: "Excellent quality and super fast delivery. Totally worth the price!" },
  { rating: 5, comment: "Looks even better in person. Build quality is top notch." },
  { rating: 4, comment: "Very good product for daily use. Packaging was neat and secure." },
  { rating: 4, comment: "Value for money. Works smoothly as described in the listing." },
  { rating: 5, comment: "Loved it! Would definitely recommend to friends and family." },
  { rating: 4, comment: "Good performance and finish. Delivery took 3 days." },
  { rating: 3, comment: "Decent product for the price, meets basic expectations." },
  { rating: 5, comment: "Genuine product and great seller support. 5 stars!" },
];

const undoShowcase = async () => {
  if (!fs.existsSync(SHOWCASE_HISTORY_PATH)) {
    console.log("No .seed-showcase-history.json found. Nothing to undo.");
    process.exit(0);
  }

  const history = JSON.parse(
    fs.readFileSync(SHOWCASE_HISTORY_PATH, "utf-8"),
  ) as { reviewIds?: string[]; couponIds?: string[] };

  const reviewIds = history.reviewIds || [];
  const couponIds = history.couponIds || [];

  const BATCH = 200;
  for (let i = 0; i < reviewIds.length; i += BATCH) {
    await db
      .delete(review)
      .where(inArray(review.id, reviewIds.slice(i, i + BATCH)));
  }

  if (couponIds.length > 0) {
    await db.delete(discount).where(inArray(discount.id, couponIds));
  }

  fs.unlinkSync(SHOWCASE_HISTORY_PATH);
  console.log(
    `Reverted! Deleted ${reviewIds.length} seeded reviews and ${couponIds.length} seeded coupons.`,
  );
  process.exit(0);
};

const run = async () => {
  if (process.argv.includes("--undo")) {
    await undoShowcase();
    return;
  }

  const users = await db.select({ id: user.id }).from(user).limit(20);
  if (users.length === 0) {
    console.error("No users found in DB. Please sign up at least 1 user first.");
    process.exit(1);
  }

  // 1. Seed Reviews for products that currently have 0 reviews
  const allProducts = await db.select({ id: product.id }).from(product);
  const existingReviews = await db
    .select({ productId: review.productId })
    .from(review);
  const reviewedProductIds = new Set(
    existingReviews.map((r) => r.productId).filter(Boolean),
  );

  const productsNeedingReviews = allProducts.filter(
    (p) => !reviewedProductIds.has(p.id),
  );

  const reviewRows: Array<{
    rating: number;
    comment: string;
    productId: string;
    userId: string;
  }> = [];

  for (let pIdx = 0; pIdx < productsNeedingReviews.length; pIdx++) {
    const prod = productsNeedingReviews[pIdx]!;
    const count = (pIdx % 3) + 2; // 2 to 4 reviews per product
    for (let j = 0; j < count; j++) {
      const sample = REVIEW_POOL[(pIdx + j) % REVIEW_POOL.length]!;
      const reviewer = users[(pIdx + j) % users.length]!;
      reviewRows.push({
        rating: sample.rating,
        comment: sample.comment,
        productId: prod.id,
        userId: reviewer.id,
      });
    }
  }

  const insertedReviewIds: string[] = [];
  const BATCH = 200;
  for (let i = 0; i < reviewRows.length; i += BATCH) {
    const chunk = reviewRows.slice(i, i + BATCH);
    const inserted = await db
      .insert(review)
      .values(chunk)
      .returning({ id: review.id });
    for (const r of inserted) insertedReviewIds.push(r.id);
    console.log(
      `Inserted ${insertedReviewIds.length}/${reviewRows.length} reviews`,
    );
  }

  // 2. Seed Coupons if none exist
  const existingCoupons = await db.select({ id: discount.id }).from(discount).limit(1);
  const insertedCouponIds: string[] = [];

  if (existingCoupons.length === 0) {
    const coupons = await db
      .insert(discount)
      .values([
        {
          code: "KARTIFY15",
          description: "15% off on orders above ₹500",
          discountType: "percentage",
          value: 15,
          minOrderAmount: "500.00",
          isActive: true,
        },
        {
          code: "FLAT100",
          description: "Flat ₹100 off on orders above ₹300",
          discountType: "flat",
          value: 100,
          minOrderAmount: "300.00",
          isActive: true,
        },
        {
          code: "WELCOME20",
          description: "20% off on orders above ₹1000",
          discountType: "percentage",
          value: 20,
          minOrderAmount: "1000.00",
          isActive: true,
        },
      ])
      .returning({ id: discount.id });
    for (const c of coupons) insertedCouponIds.push(c.id);
    console.log(`Seeded ${insertedCouponIds.length} testing coupons (KARTIFY15, FLAT100, WELCOME20).`);
  }

  fs.writeFileSync(
    SHOWCASE_HISTORY_PATH,
    JSON.stringify({
      reviewIds: insertedReviewIds,
      couponIds: insertedCouponIds,
    }),
  );

  console.log(
    `Showcase seed complete! Run "npm run unseed:showcase" anytime to revert.`,
  );
  process.exit(0);
};

run().catch((err) => {
  console.error("Showcase seed failed:", err);
  process.exit(1);
});
