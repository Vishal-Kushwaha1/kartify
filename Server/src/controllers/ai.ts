import { desc, eq } from "drizzle-orm";
import { fromNodeHeaders } from "better-auth/node";
import Fuse from "fuse.js";
import { db } from "../db/db.js";
import redis from "../db/redis.js";
import { order } from "../models/order.js";
import { product } from "../models/product.js";
import { review } from "../models/review.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { auth } from "../utils/auth.js";
import { geminiModel } from "../utils/gemini.js";

const parseGeminiJson = <T>(raw: string | undefined): T | null => {
  if (!raw) return null;
  const cleaned = raw.replace(/```json|```/gi, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
};

export const chatAssistant = asyncHandler(async (req, res) => {
  const { message, history = [] } = req.body as {
    message?: string;
    history?: Array<{ role: "user" | "assistant"; text: string }>;
  };

  if (!message || !message.trim()) {
    throw new ApiError(400, "Message is required");
  }

  // Optional session lookup so guests can also use the assistant
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });
  const currentUser = session?.user;

  const activeProducts = await db
    .select({
      id: product.id,
      name: product.name,
      description: product.description,
      price: product.price,
      stock: product.stock,
      category: product.category,
      image: product.image,
    })
    .from(product)
    .where(eq(product.isActive, true))
    .limit(60);

  // Use Fuse to prioritize most relevant products for the user's query
  const fuse = new Fuse(activeProducts, {
    keys: ["name", "description", "category"],
    threshold: 0.5,
  });
  const matched = fuse.search(message.trim(), { limit: 12 }).map((r) => r.item);
  const catalogContext =
    matched.length > 0 ? matched : activeProducts.slice(0, 12);

  let recentOrdersContext: Array<{
    id: string;
    status: string;
    totalAmount: string;
    shipmentId: string | null;
    createdAt: Date;
  }> = [];

  if (currentUser?.id) {
    recentOrdersContext = await db
      .select({
        id: order.id,
        status: order.status,
        totalAmount: order.totalAmount,
        shipmentId: order.shipmentId,
        createdAt: order.createdAt,
      })
      .from(order)
      .where(eq(order.userId, currentUser.id))
      .orderBy(desc(order.createdAt))
      .limit(5);
  }

  const prompt = `
You are Kartify's helpful, concise AI Shopping Assistant.
Reply in the same language/style the user uses (English or Hinglish). Keep answers short, friendly, and accurate.
ONLY recommend products from the catalog below—never invent products or prices.

User info: ${currentUser ? `Logged in as ${currentUser.name}` : "Guest user"}
Recent user orders: ${JSON.stringify(recentOrdersContext)}

Relevant Kartify Catalog:
${JSON.stringify(
  catalogContext.map((p) => ({
    id: p.id,
    name: p.name,
    price: p.price,
    stock: p.stock,
    category: p.category,
    desc: p.description?.slice(0, 120) ?? "",
  })),
)}

Recent conversation:
${JSON.stringify(history.slice(-6))}

User message: "${message.trim()}"

Return ONLY valid JSON (no markdown fences) in this exact shape:
{
  "reply": "Your helpful response here",
  "productIds": ["optional matching product id 1", "optional id 2"]
}
Rules:
- Include up to 3 relevant productIds ONLY if the user is asking for product suggestions or searching for items. Otherwise return [].
`;

  const raw = await geminiModel(prompt);
  const parsed = parseGeminiJson<{ reply: string; productIds?: string[] }>(raw);

  const replyText =
    parsed?.reply ||
    raw?.replace(/```json|```/gi, "").trim() ||
    "Sorry, I couldn't process that right now. Please try again!";

  const recommendedIds = Array.isArray(parsed?.productIds)
    ? parsed.productIds
    : [];
  const recommendedProducts = catalogContext.filter((p) =>
    recommendedIds.includes(p.id),
  );

  return res.json(
    new ApiResponse(
      200,
      {
        reply: replyText,
        products: recommendedProducts,
      },
      "AI response generated",
    ),
  );
});

export const generateProductListing = asyncHandler(async (req, res) => {
  const { name, price, notes } = req.body as {
    name?: string;
    price?: number | string;
    notes?: string;
  };

  if (!name || name.trim().length < 2) {
    throw new ApiError(400, "Product name is required");
  }

  const prompt = `
You are an e-commerce copywriter for Kartify.
Generate a compelling, clear, SEO-friendly product description (2-3 sentences, max 350 characters) and 2-4 concise category tags for this product:
- Name: ${name.trim()}
${price ? `- Price: ₹${price}` : ""}
${notes ? `- Seller notes: ${notes.trim()}` : ""}

Return ONLY valid JSON (no markdown fences) in this exact shape:
{
  "description": "...",
  "categories": ["Category1", "Category2"]
}
`;

  const raw = await geminiModel(prompt);
  const parsed = parseGeminiJson<{
    description: string;
    categories: string[];
  }>(raw);

  if (!parsed?.description) {
    throw new ApiError(500, "Failed to generate listing details");
  }

  return res.json(
    new ApiResponse(
      200,
      {
        description: parsed.description,
        categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      },
      "Listing generated",
    ),
  );
});

export const getReviewSummary = asyncHandler(async (req, res) => {
  const { productId } = req.params as { productId: string };
  if (!productId) {
    throw new ApiError(400, "Product ID is required");
  }

  const cacheKey = `review-summary:${productId}`;
  const cached = await redis.get(cacheKey);
  if (cached) {
    return res.json(
      new ApiResponse(200, JSON.parse(cached), "Review summary fetched"),
    );
  }

  const productReviews = await db
    .select({
      rating: review.rating,
      comment: review.comment,
    })
    .from(review)
    .where(eq(review.productId, productId))
    .limit(30);

  if (productReviews.length < 2) {
    return res.json(
      new ApiResponse(200, null, "Not enough reviews to summarize"),
    );
  }

  const prompt = `
Summarize these customer product reviews into a concise overview.
Reviews: ${JSON.stringify(productReviews)}

Return ONLY valid JSON (no markdown fences) in this exact shape:
{
  "verdict": "One short sentence overall verdict",
  "pros": ["up to 3 short pros"],
  "cons": ["up to 2 short cons, or empty array if none"]
}
`;

  const raw = await geminiModel(prompt);
  const parsed = parseGeminiJson<{
    verdict: string;
    pros: string[];
    cons: string[];
  }>(raw);

  if (!parsed?.verdict) {
    return res.json(new ApiResponse(200, null, "Summary unavailable"));
  }

  await redis.set(cacheKey, JSON.stringify(parsed), "EX", 3600);
  return res.json(new ApiResponse(200, parsed, "Review summary generated"));
});
