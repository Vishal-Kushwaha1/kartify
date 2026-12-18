import { eq } from "drizzle-orm";
import { db } from "../db/db.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import type { User } from "../utils/auth.js";
import { uploadOnCloudinary } from "../utils/cloudinary.js";
import { seller } from "../models/seller.js";
import { user as userTable } from "../models/user.js";

export const applyForSeller = asyncHandler(async (req, res) => {
  const user = req.user as User;
  if (!user?.id) {
    throw new ApiError(401, "User not authenticated");
  }
  const existing = await db
    .select()
    .from(seller)
    .where(eq(seller.userId, user.id));
  if (existing[0]) {
    throw new ApiError(400, "Application already submitted");
  }
  const {
    storeName,
    storeDescription,
    storeLocation,
    panNumber,
    aadharNumber,
    gstNumber,
  } = req.body;

  const files = req.files as {
    gstCertificate?: Express.Multer.File[];
    shopImage?: Express.Multer.File[];
  };

  const gstCertificate = files?.gstCertificate?.[0];
  const shopImage = files?.shopImage?.[0];
  if (
    !storeName ||
    !panNumber ||
    panNumber.length !== 10 ||
    !aadharNumber ||
    aadharNumber.length !== 12 ||
    !gstNumber ||
    gstNumber.length !== 15
  ) {
    throw new ApiError(400, "Invalid Input");
  }
  if (!gstCertificate || !shopImage) {
    throw new ApiError(400, "Files are required");
  }

  const gstCertificateUrl = await uploadOnCloudinary(gstCertificate.path);
  const shopImageUrl = await uploadOnCloudinary(shopImage.path);

  if (!gstCertificateUrl || !shopImageUrl) {
    throw new ApiError(500, "Cloudinary error");
  }
  const result = await db
    .insert(seller)
    .values({
      storeName,
      ...(storeDescription && { storeDescription }),
      ...(storeLocation && { storeLocation }),
      userId: user.id,
      panNumber,
      aadharNumber,
      gstNumber,
      gstCertificate: gstCertificateUrl.secure_url,
      shopImage: shopImageUrl.secure_url,
    })
    .returning();

  if (!result[0]) {
    throw new ApiError(500, "DB error");
  }
  return res.json(new ApiResponse(200, result[0], "Applied successfully"));
});

export const getSellerById = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) {
    throw new ApiError(401, "Unauthorized");
  }
  const result = await db
    .select()
    .from(seller)
    .where(eq(seller.userId, user.id));
  if (!result) {
    throw new ApiError(404, "Seller not found");
  }
  res.json(new ApiResponse(200, result[0], "Seller found"));
});

export const updateProfile = asyncHandler(async (req, res) => {
  const user = req.user as User;
  if (!user?.id) {
    throw new ApiError(401, "Unauthorized");
  }

  const { name, phone } = req.body as { name?: string; phone?: string };
  const updates: Partial<typeof userTable.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (name !== undefined) {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      throw new ApiError(400, "Name must be at least 2 characters");
    }
    updates.name = trimmed;
  }

  if (phone !== undefined) {
    const trimmedPhone = phone.trim();
    if (trimmedPhone && !/^[6-9]\d{9}$/.test(trimmedPhone)) {
      throw new ApiError(400, "Enter a valid 10-digit mobile number");
    }
    updates.phone = trimmedPhone || null;
  }

  const [updated] = await db
    .update(userTable)
    .set(updates)
    .where(eq(userTable.id, user.id))
    .returning();

  return res.json(new ApiResponse(200, updated, "Profile updated"));
});

export const updateSellerStore = asyncHandler(async (req, res) => {
  const user = req.user as User;
  if (!user?.id) {
    throw new ApiError(401, "Unauthorized");
  }

  const { storeName, storeDescription, storeLocation } = req.body as {
    storeName?: string;
    storeDescription?: string;
    storeLocation?: string;
  };

  const updates: Partial<typeof seller.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (storeName !== undefined) {
    if (storeName.trim().length < 2) {
      throw new ApiError(400, "Store name must be at least 2 characters");
    }
    updates.storeName = storeName.trim();
  }
  if (storeDescription !== undefined) {
    updates.storeDescription = storeDescription.trim();
  }
  if (storeLocation !== undefined) {
    updates.storeLocation = storeLocation.trim();
  }

  const [updated] = await db
    .update(seller)
    .set(updates)
    .where(eq(seller.userId, user.id))
    .returning();

  if (!updated) {
    throw new ApiError(404, "Seller store not found");
  }

  return res.json(new ApiResponse(200, updated, "Store updated successfully"));
});
