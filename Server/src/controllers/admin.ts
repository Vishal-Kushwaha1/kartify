import { asyncHandler } from "../utils/asyncHandler.js";
import { db, dbPool } from "../db/db.js";
import { seller } from "../models/seller.js";
import { and, eq } from "drizzle-orm";
import { ApiResponse } from "../utils/ApiResponse.js";
import { user } from "../models/index.js";
import { ApiError } from "../utils/ApiError.js";
import { order } from "../models/order.js";
import { orderItem } from "../models/orderItem.js";
import { product, publicProductColumns } from "../models/product.js";
import { payment } from "../models/payment.js";
import { shipment } from "../models/shipment.js";
import redis from "../db/redis.js";
import { desc } from "drizzle-orm";
import {
  assertOrderTransition,
  syncOrderShipment,
} from "../utils/shipment.js";
import {
  sendOrderStatusEmail,
  sendSellerApprovedEmail,
  sendSellerRejectedEmail,
} from "../utils/emailTemplates.js";

export const getAllPendingSellers = asyncHandler(async (req, res) => {
  const result = await db
    .select()
    .from(seller)
    .where(eq(seller.isVerified, false));
  res.json(new ApiResponse(200, result, "List of all pending seller"));
});

export const getAllSellers = asyncHandler(async (req, res) => {
  const result = await db.select().from(seller);
  res.json(new ApiResponse(200, result, "List of seller"));
});

export const getSellerById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!id) {
    throw new ApiError(400, "Seller id is required");
  }
  const result = await db
    .select()
    .from(seller)
    .where(eq(seller.id, id as string));
  if (!result) {
    throw new ApiError(404, "Seller not found");
  }
  res.json(new ApiResponse(200, result[0], "Seller found"));
});

export const getUserById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await db
    .select()
    .from(user)
    .where(eq(user.id, id as string));
  if (!result[0]) {
    throw new ApiError(404, "User does not exist");
  }
  res.json(new ApiResponse(200, result[0], "user"));
});

export const getAllUsers = asyncHandler(async (req, res) => {
  const result = await db.select().from(user);
  res.json(new ApiResponse(200, result, "List of users"));
});

export const makeSellerVerified = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  if (!id) throw new ApiError(404, "Seller id is required");
  let approvedInfo: { userId: string; storeName: string } | null = null;
  await dbPool.transaction(async (trx) => {
    const result = await trx
      .update(seller)
      .set({ isVerified: true })
      .where(and(eq(seller.id, id), eq(seller.isVerified, false)))
      .returning();
    if (!result[0]) {
      throw new ApiError(402, "Seller already verified");
    }
    await trx
      .update(user)
      .set({ role: "seller" })
      .where(eq(user.id, result[0].userId));
    approvedInfo = {
      userId: result[0].userId,
      storeName: result[0].storeName,
    };
  });

  if (approvedInfo) {
    const info = approvedInfo as { userId: string; storeName: string };
    const sellerUser = await db
      .select({ email: user.email, name: user.name })
      .from(user)
      .where(eq(user.id, info.userId));
    if (sellerUser[0]?.email) {
      sendSellerApprovedEmail(sellerUser[0].email, {
        name: sellerUser[0].name || "Seller",
        storeName: info.storeName,
      }).catch((err) => console.error("Seller approval email failed:", err));
    }
  }

  res.json(new ApiResponse(200, null, "Seller verified"));
});

export const blockSeller = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  if (!id) throw new ApiError(404, "Seller id is required");
  const result = await db
    .update(seller)
    .set({ isActive: false })
    .where(and(eq(seller.id, id), eq(seller.isActive, true)))
    .returning();
  if (!result[0]) {
    throw new ApiError(402, "Seller already blocked or not found");
  }
  res.json(new ApiResponse(200, null, "Seller blocked"));
});

export const unBlockSeller = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  if (!id) throw new ApiError(404, "Seller id is required");
  const result = await db
    .update(seller)
    .set({ isActive: true })
    .where(and(eq(seller.id, id), eq(seller.isActive, false)))
    .returning();
  if (!result[0]) {
    throw new ApiError(402, "Seller already active or not found");
  }
  res.json(new ApiResponse(200, null, "Seller unblocked"));
});

export const blockUser = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  if (!id) throw new ApiError(404, "User id is required");
  const result = await db
    .update(user)
    .set({ isActive: false })
    .where(and(eq(user.id, id), eq(user.isActive, true)))
    .returning();
  if (!result[0]) {
    throw new ApiError(402, "User already blocked or not found");
  }
  res.json(new ApiResponse(200, null, "User blocked"));
});

export const unBlockUser = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  if (!id) throw new ApiError(404, "User id is required");
  const result = await db
    .update(user)
    .set({ isActive: true })
    .where(and(eq(user.id, id), eq(user.isActive, false)))
    .returning();
  if (!result[0]) {
    throw new ApiError(402, "User already active or not found");
  }
  res.json(new ApiResponse(200, null, "User unblocked"));
});

export const getAllOrders = asyncHandler(async (req, res) => {
  const result = await db
    .select()
    .from(order)
    .leftJoin(orderItem, eq(orderItem.orderId, order.id))
    .leftJoin(product, eq(product.id, orderItem.productId))
    .leftJoin(payment, eq(payment.orderId, order.id))
    .orderBy(desc(order.createdAt));

  if (!result.length) {
    return res.json(new ApiResponse(200, [], "No order found"));
  }

  const orderMap = new Map();

  for (const row of result) {
    const orderId = row.order.id;
    if (!orderMap.has(orderId)) {
      orderMap.set(orderId, {
        ...row.order,
        paymentMethod: row.payment?.provider ?? null,
        items: [],
      });
    }
    if (row.order_item) {
      const existingItems = orderMap.get(orderId).items;
      if (!existingItems.some((i: any) => i.id === row.order_item!.id)) {
        existingItems.push({
          ...row.order_item,
          product: row.product,
        });
      }
    }
  }
  const orders = Array.from(orderMap.values());
  res.json(new ApiResponse(200, orders, "Orders found"));
});

export const getOrderById = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  if (!id) throw new ApiError(400, "Order Id is required");

  const result = await db
    .select()
    .from(order)
    .where(eq(order.id, id))
    .leftJoin(orderItem, eq(orderItem.orderId, order.id))
    .leftJoin(product, eq(product.id, orderItem.productId))
    .leftJoin(payment, eq(payment.orderId, order.id))
    .leftJoin(shipment, eq(shipment.orderId, order.id));

  if (!result.length) {
    throw new ApiError(404, "Order not found");
  }

  const firstRow = result[0];
  const seenItemIds = new Set<string>();
  const items = [];
  for (const row of result) {
    if (row.order_item && !seenItemIds.has(row.order_item.id)) {
      seenItemIds.add(row.order_item.id);
      items.push({
        ...row.order_item,
        product: row.product,
      });
    }
  }

  const orderData = {
    ...firstRow?.order,
    paymentMethod: firstRow?.payment?.provider ?? null,
    paymentId: firstRow?.payment?.providerPaymentId ?? null,
    shipment: firstRow?.shipment ?? null,
    items,
  };
  res.json(new ApiResponse(200, orderData, "Order fetched"));
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  const { status } = req.body;

  if (!id) throw new ApiError(400, "Order Id is required");
  if (!status) throw new ApiError(400, "Status is required");

  const updatedOrder = await dbPool.transaction(async (trx) => {
    const existing = await trx
      .select({ id: order.id, status: order.status })
      .from(order)
      .where(eq(order.id, id));

    if (!existing[0]) {
      throw new ApiError(404, "Order not found");
    }

    assertOrderTransition(existing[0].status, status);

    const result = await trx
      .update(order)
      .set({ status, updatedAt: new Date() })
      .where(eq(order.id, id))
      .returning();

    await syncOrderShipment(trx, id, status);
    return result[0];
  });

  if (updatedOrder?.userId) {
    const buyer = await db
      .select({ email: user.email, name: user.name })
      .from(user)
      .where(eq(user.id, updatedOrder.userId));
    if (buyer[0]?.email) {
      sendOrderStatusEmail(buyer[0].email, {
        name: buyer[0].name || "Customer",
        orderId: id,
        status,
        trackingNumber: updatedOrder.shipmentId,
      }).catch((err) => console.error("Status email failed:", err));
    }
  }

  res.json(new ApiResponse(200, updatedOrder, "Order status updated"));
});

export const rejectSeller = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  const { reason } = req.body as { reason?: string };

  if (!id) throw new ApiError(400, "Seller id is required");

  const existing = await db.select().from(seller).where(eq(seller.id, id));
  if (!existing[0]) {
    throw new ApiError(404, "Seller application not found");
  }
  if (existing[0].isVerified) {
    throw new ApiError(400, "Cannot reject an already verified seller");
  }

  await db.delete(seller).where(eq(seller.id, id));

  const applicant = await db
    .select({ email: user.email, name: user.name })
    .from(user)
    .where(eq(user.id, existing[0].userId));

  if (applicant[0]?.email) {
    sendSellerRejectedEmail(applicant[0].email, {
      name: applicant[0].name || "Applicant",
      storeName: existing[0].storeName,
      ...(reason?.trim() ? { reason: reason.trim() } : {}),
    }).catch((err) => console.error("Seller rejection email failed:", err));
  }

  res.json(new ApiResponse(200, null, "Seller application rejected"));
});

export const getAllProductsAdmin = asyncHandler(async (_req, res) => {
  const rows = await db
    .select({
      ...publicProductColumns,
      storeName: seller.storeName,
    })
    .from(product)
    .leftJoin(seller, eq(product.sellerId, seller.id))
    .orderBy(desc(product.createdAt));

  res.json(new ApiResponse(200, rows, "All products fetched"));
});

export const toggleProductAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  if (!id) throw new ApiError(400, "Product id is required");

  const existing = await db
    .select(publicProductColumns)
    .from(product)
    .where(eq(product.id, id));
  if (!existing[0]) {
    throw new ApiError(404, "Product not found");
  }

  const [updated] = await db
    .update(product)
    .set({ isActive: !existing[0].isActive, updatedAt: new Date() })
    .where(eq(product.id, id))
    .returning(publicProductColumns);

  const pageKeys = await redis.keys("products:page:*");
  const keysToDel = [
    ...pageKeys,
    `product:${id}`,
    `seller:${existing[0].userId}:products`,
    "products:categories",
  ];
  if (keysToDel.length > 0) {
    await redis.del(...keysToDel);
  }

  res.json(
    new ApiResponse(
      200,
      updated,
      `Product ${updated?.isActive ? "activated" : "deactivated"}`,
    ),
  );
});
