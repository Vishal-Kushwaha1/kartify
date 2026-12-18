import {
  and,
  arrayContains,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  ilike,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { db } from "../db/db.js";
import { product, publicProductColumns } from "../models/product.js";
import { seller } from "../models/seller.js";
import { generateProductEmbedding } from "../utils/gemini.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import type { User } from "../utils/auth.js";
import { uploadOnCloudinary } from "../utils/cloudinary.js";
import Fuse from "fuse.js";
import redis from "../db/redis.js";

const invalidateProductCache = async (
  productId?: string,
  sellerUserId?: string,
) => {
  const keysToDelete: string[] = [];
  if (productId) keysToDelete.push(`product:${productId}`);
  if (sellerUserId) {
    keysToDelete.push(`seller:${sellerUserId}:products`);
    if (productId) keysToDelete.push(`seller:${sellerUserId}:product:${productId}`);
  }
  const pageKeys = await redis.keys("products:page:*");
  const searchKeys = await redis.keys("products:search:*");
  keysToDelete.push(...pageKeys, ...searchKeys, "products:categories");
  if (keysToDelete.length > 0) {
    await redis.del(...keysToDelete);
  }
};

export const createProduct = asyncHandler(async (req, res) => {
  const user = req.user as User;
  if (!user?.id) {
    throw new ApiError(401, "User not authenticated");
  }

  const { name, description, price, stock, category } = req.body;
  if (!name || !price) {
    throw new ApiError(400, "Name and price are required");
  }

  const sellerData = await db
    .select()
    .from(seller)
    .where(eq(seller.userId, user.id));

  if (!sellerData[0]) {
    throw new ApiError(403, "Seller account not found");
  }

  const files = req.files as { [fieldName: string]: Express.Multer.File[] };
  const images = files?.image || [];
  if (images.length > 5) {
    throw new ApiError(400, "Maximum 5 images allowed");
  }

  const uploaded = await Promise.all(
    images.map(async (file) => {
      const response = await uploadOnCloudinary(file.path);
      return response?.secure_url;
    }),
  );

  const imageUrls = uploaded.filter(Boolean) as string[];

  if (imageUrls.length !== images.length) {
    throw new ApiError(500, "Some images failed to upload");
  }

  const categoryList = Array.isArray(category) ? category : [];
  const embedding = await generateProductEmbedding({
    name,
    description: description || "",
    category: categoryList,
  });

  const newProduct = await db
    .insert(product)
    .values({
      name,
      description: description || "",
      price: Number(price),
      stock: stock ? Number(stock) : 0,
      category: categoryList,
      image: imageUrls || [],
      isActive: true,
      embedding,
      sellerId: sellerData[0].id,
      userId: user.id,
    })
    .returning(publicProductColumns);

  if (!newProduct || !newProduct[0]) {
    throw new ApiError(500, "DB error");
  }

  await invalidateProductCache(newProduct[0].id, user.id);
  return res
    .status(201)
    .json(new ApiResponse(201, newProduct[0], "Product created successfully"));
});

export const updateProduct = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  const {
    name,
    description,
    price,
    stock,
    category,
    isActive = false,
  } = req.body;

  const files = req.files as { [filedname: string]: Express.Multer.File[] };
  const image = files?.image || [];

  if (image.length > 5) {
    throw new ApiError(400, "Maximum 5 images allowed");
  }

  const updates: Partial<typeof product.$inferInsert> = {};

  if (name) updates.name = name;
  if (description) updates.description = description;
  if (price) updates.price = price;
  if (stock !== undefined) updates.stock = Number(stock);
  if (isActive !== undefined) updates.isActive = isActive;
  if (category) {
    updates.category = Array.isArray(category) ? category : [category];
  }
  if (image.length > 0) {
    const uploaded = await Promise.all(
      image.map(async (file) => {
        const res = await uploadOnCloudinary(file.path);
        return res?.secure_url;
      }),
    );
    const imageUrls = uploaded.filter(Boolean) as string[];

    if (imageUrls.length !== image.length) {
      throw new ApiError(500, "Some images failed to upload");
    }

    updates.image = imageUrls;
  }
  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, "No filed to update");
  }

  if (name || description || category) {
    const current = req.product;
    const embedding = await generateProductEmbedding({
      name: name ?? current?.name ?? "",
      description: description ?? current?.description ?? "",
      category: updates.category ?? current?.category ?? [],
    });
    if (embedding) {
      updates.embedding = embedding;
    }
  }

  const updatedProduct = await db
    .update(product)
    .set(updates)
    .where(eq(product.id, id))
    .returning(publicProductColumns);

  if (!updatedProduct[0]) {
    throw new ApiError(500, "Failed to update product");
  }
  await invalidateProductCache(id, req.user?.id);
  return res.json(
    new ApiResponse(201, updatedProduct[0], "Product updated successfully"),
  );
});

export const getAllProducts = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.max(Number(req.query.limit) || 20, 1);
  const search = (req.query.search as string | undefined)?.trim();
  const category = (req.query.category as string | undefined)?.trim();
  const minPrice = req.query.minPrice ? Number(req.query.minPrice) : undefined;
  const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
  const inStock = req.query.inStock === "true";
  const sort = (req.query.sort as string | undefined) || "newest";
  const skip = (page - 1) * limit;

  const hasDynamicFilters =
    Boolean(search) ||
    Boolean(category) ||
    minPrice !== undefined ||
    maxPrice !== undefined ||
    inStock ||
    sort !== "newest";

  if (!hasDynamicFilters) {
    const cacheKey = `products:page:${page}:${limit}`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      return res.json(
        new ApiResponse(200, JSON.parse(cached), "Product Fetched"),
      );
    }
  }

  const conditions = [eq(product.isActive, true)];
  if (category && category !== "all") {
    conditions.push(arrayContains(product.category, [category]));
  }
  if (minPrice !== undefined && !Number.isNaN(minPrice)) {
    conditions.push(gte(product.price, minPrice));
  }
  if (maxPrice !== undefined && !Number.isNaN(maxPrice)) {
    conditions.push(lte(product.price, maxPrice));
  }
  if (inStock) {
    conditions.push(gt(product.stock, 0));
  }

  const whereClause = and(...conditions);

  const orderByClause =
    sort === "random"
      ? sql`RANDOM()`
      : sort === "price_asc"
        ? asc(product.price)
        : sort === "price_desc"
          ? desc(product.price)
          : sort === "name_asc"
            ? asc(product.name)
            : desc(product.createdAt);

  if (search) {
    const searchCacheKey = `products:search:${Buffer.from(
      JSON.stringify({
        search,
        category,
        minPrice,
        maxPrice,
        inStock,
        sort,
        page,
        limit,
      }),
    ).toString("base64url")}`;
    const cachedSearch = await redis.get(searchCacheKey);
    if (cachedSearch) {
      return res.json(
        new ApiResponse(200, JSON.parse(cachedSearch), "Product fetched"),
      );
    }

    const filteredActive = await db
      .select(publicProductColumns)
      .from(product)
      .where(whereClause)
      .orderBy(orderByClause);

    const fuse = new Fuse(filteredActive, {
      keys: ["name", "description", "category"],
      threshold: 0.4,
    });
    const matched = fuse.search(search).map((r) => r.item);
    const totalCount = matched.length;
    const totalPages = Math.max(Math.ceil(totalCount / limit), 1);
    const paginated = matched.slice(skip, skip + limit);

    const searchResponse = {
      products: paginated,
      totalPages,
      currentPage: page,
      totalProducts: totalCount,
    };
    await redis.set(searchCacheKey, JSON.stringify(searchResponse), "EX", 180);

    return res.json(new ApiResponse(200, searchResponse, "Product fetched"));
  }

  const totalProducts = await db
    .select({ value: count(product.id) })
    .from(product)
    .where(whereClause);
  const totalCount = Number(totalProducts[0]?.value || 0);
  const totalPages = Math.max(Math.ceil(totalCount / limit), 1);

  const allProducts = await db
    .select(publicProductColumns)
    .from(product)
    .where(whereClause)
    .orderBy(orderByClause)
    .limit(limit)
    .offset(skip);

  const responseData = {
    products: allProducts,
    totalPages,
    currentPage: page,
    totalProducts: totalCount,
  };

  if (!hasDynamicFilters) {
    const cacheKey = `products:page:${page}:${limit}`;
    await redis.set(cacheKey, JSON.stringify(responseData), "EX", 600);
  }
  return res.json(new ApiResponse(200, responseData, "Product fetched"));
});

export const getProductCategories = asyncHandler(async (_req, res) => {
  const cacheKey = "products:categories";
  const cached = await redis.get(cacheKey);
  if (cached) {
    return res.json(
      new ApiResponse(200, JSON.parse(cached), "Categories fetched"),
    );
  }

  const rows = await db
    .select({ category: product.category })
    .from(product)
    .where(eq(product.isActive, true));

  const categorySet = new Set<string>();
  for (const row of rows) {
    for (const cat of row.category || []) {
      const trimmed = cat.trim();
      if (trimmed) categorySet.add(trimmed);
    }
  }

  const categories = Array.from(categorySet).sort((a, b) =>
    a.localeCompare(b),
  );
  await redis.set(cacheKey, JSON.stringify(categories), "EX", 600);
  return res.json(new ApiResponse(200, categories, "Categories fetched"));
});

export const getProductById = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  if (!id) {
    return res.json(new ApiError(400, "Product id is required"));
  }

  const cacheKey = `product:${id}`;
  const cachedData = await redis.get(cacheKey);
  if (cachedData) {
    return res.json(
      new ApiResponse(200, JSON.parse(cachedData), "Product founded"),
    );
  }

  const productData = await db
    .select(publicProductColumns)
    .from(product)
    .where(eq(product.id, id));
  if (!productData.length) {
    return res.json(new ApiError(404, "Product not found"));
  }

  let sellerStore = "Kartify Seller";
  if (productData[0]?.sellerId) {
    const sellerData = await db
      .select()
      .from(seller)
      .where(eq(seller.id, productData[0].sellerId));
    if (sellerData.length > 0 && sellerData[0]?.storeName) {
      sellerStore = sellerData[0].storeName;
    }
  }

  const responseData = { ...productData[0], sellerStore };
  await redis.set(cacheKey, JSON.stringify(responseData), "EX", 600);

  return res.json(new ApiResponse(200, responseData, "Product founded"));
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  if (!id) {
    throw new ApiError(400, "Product id is required");
  }
  const deletedProduct = await db
    .delete(product)
    .where(eq(product.id, id))
    .returning();

  await invalidateProductCache(id, req.user?.id);
  return res.json(
    new ApiResponse(200, deletedProduct[0], "Product deleted successfully"),
  );
});

export const toggleProduct = asyncHandler(async (req, res) => {
  const current = req.product;

  if (!current) throw new ApiError(404, "Product not found");

  const updated = await db
    .update(product)
    .set({ isActive: !current.isActive })
    .where(eq(product.id, current.id))
    .returning();

  if (!updated[0]) {
    throw new ApiError(500, "Failed to update product");
  }
  const id = updated[0].id;
  await invalidateProductCache(id, req.user?.id);
  return res.json(
    new ApiResponse(
      200,
      updated[0],
      `Product ${updated[0].isActive ? "activated" : "deactivated"}`,
    ),
  );
});

export const updateProductStock = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  const { stock } = req.body;
  if (!id) {
    throw new ApiError(400, "Product id is required");
  }
  if (stock === undefined || stock < 0) {
    throw new ApiError(400, "Stock is required");
  }
  const updatedProduct = await db
    .update(product)
    .set({ stock })
    .where(eq(product.id, id))
    .returning();
  await invalidateProductCache(id, req.user?.id);
  return res.json(new ApiResponse(200, updatedProduct[0], "Stock updated"));
});

export const searchProducts = asyncHandler(async (req, res) => {
  const { productName } = req.query as { productName: string };
  if (!productName) {
    throw new ApiError(400, "Product name is required");
  }
  const searchedProducts = await db
    .select()
    .from(product)
    .where(
      or(
        ilike(product.name, `%${productName}%`),
        arrayContains(product.category, [productName]),
      ),
    );
  if (!searchedProducts[0]) {
    return res.json(new ApiResponse(404, [], "Product not found"));
  }
  return res.json(
    new ApiResponse(
      200,
      searchedProducts,
      `${searchedProducts.length} products found`,
    ),
  );
});

//TODO: work pending in filter product
export const filterProduct = asyncHandler(async (req, res) => {
  const { price, stock, category, isActive } = req.query;
  if (!price || !stock || !category || !isActive) {
    return res.json(new ApiError(400, "Give data to apply filter"));
  }
  const filteredProduct = await db
    .select()
    .from(product)
    .where(
      or(
        ilike(product.isActive, `${isActive}`),
        arrayContains(product.category, [`${category}`]),
      ),
    );
  if (!filteredProduct.length) {
    return res.json(new ApiResponse(404, [], "Product not found"));
  }
  return res.json(
    new ApiResponse(
      200,
      filteredProduct,
      `${filteredProduct.length} products found`,
    ),
  );
});

export const getAllProductsOfSeller = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) {
    throw new ApiError(401, "Unauthorized");
  }
  const cacheKey = `seller:${user.id}:products`;
  const cached = await redis.get(cacheKey);
  if (cached) {
    return res.json(
      new ApiResponse(200, JSON.parse(cached), "All products found"),
    );
  }

  const result = await db
    .select(publicProductColumns)
    .from(product)
    .where(eq(product.userId, user.id));

  await redis.set(cacheKey, JSON.stringify(result), "EX", 600);

  return res.json(new ApiResponse(200, result, "All products found"));
});

export const getSellerProductById = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) {
    throw new ApiError(401, "Unauthorized");
  }

  const { id } = req.params as { id: string };
  if (!id) {
    throw new ApiError(404, "Product id is required");
  }

  const cacheKey = `seller:${user.id}:product:${id}`;
  const cached = await redis.get(cacheKey);
  if (cached) {
    return res.json(
      new ApiResponse(200, JSON.parse(cached), "Products found"),
    );
  }

  const result = await db
    .select(publicProductColumns)
    .from(product)
    .where(and(eq(product.id, id), eq(product.userId, user.id)));
  if (!result[0]) {
    throw new ApiError(404, "Product not found");
  }
  await redis.set(cacheKey, JSON.stringify(result[0]), "EX", 600);
  return res.json(new ApiResponse(200, result[0], "Product found"));
});
