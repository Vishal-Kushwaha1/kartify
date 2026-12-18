import { and, eq, sql, gte, desc } from "drizzle-orm";
import { db, dbPool } from "../db/db.js";
import { cart } from "../models/cart.js";
import { cartItem } from "../models/cartItem.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { order } from "../models/order.js";
import { orderItem } from "../models/orderItem.js";
import { RazorpayInstance } from "../utils/razorpay.js";
import { payment } from "../models/payment.js";
import crypto from "crypto";
import Stripe from "stripe";
import { product } from "../models/product.js";
import { seller } from "../models/seller.js";
import { discount } from "../models/discount.js";
import { shipment } from "../models/shipment.js";
import { user as userTable } from "../models/user.js";
import redis from "../db/redis.js";
import { validateAndComputeCoupon } from "../utils/coupon.js";
import {
  assertOrderTransition,
  syncOrderShipment,
} from "../utils/shipment.js";
import {
  sendOrderConfirmationEmail,
  sendOrderStatusEmail,
} from "../utils/emailTemplates.js";

const createOrderFromCart = async ({
  trx,
  userId,
  addressId,
  couponCode,
}: {
  trx: any;
  userId: string;
  addressId: string;
  couponCode?: string;
}) => {
  const userCart = await trx.select().from(cart).where(eq(cart.userId, userId));

  if (!userCart[0]) throw new ApiError(404, "Cart not found");

  const cartItems = await trx
    .select({
      cartItem,
      product,
    })
    .from(cartItem)
    .innerJoin(product, eq(cartItem.productId, product.id))
    .where(eq(cartItem.cartId, userCart[0].id));

  if (!cartItems[0]) throw new ApiError(402, "Cart is empty");

  for (const row of cartItems) {
    if (!row.product.isActive) {
      throw new ApiError(
        400,
        `${row.product.name} is currently unavailable`,
      );
    }
    if (row.product.stock < row.cartItem.quantity) {
      throw new ApiError(
        400,
        `Insufficient stock for ${row.product.name} (${row.product.stock} left)`,
      );
    }
  }

  const amount = cartItems.reduce((sum: number, row: any) => {
    return sum + Number(row.cartItem.price) * row.cartItem.quantity;
  }, 0);

  const subTotal = Number(amount.toFixed(2));
  let discountAmount = 0;
  let discountId: string | null = null;

  if (couponCode?.trim()) {
    const applied = await validateAndComputeCoupon(trx, couponCode, subTotal);
    discountAmount = applied.discountAmount;
    discountId = applied.coupon.id;
  }

  const discountedSubTotal = Math.max(subTotal - discountAmount, 0);
  const deliveryFee = subTotal > 400 ? 0 : 60;
  const gst = Number((discountedSubTotal * 0.18).toFixed(2));
  const total = Number((discountedSubTotal + gst + deliveryFee).toFixed(2));

  const orderData = await trx
    .insert(order)
    .values({
      status: "pending",
      totalAmount: String(total),
      addressId,
      userId,
      discountId,
    })
    .returning();

  if (!orderData[0]) throw new ApiError(400, "Order not created");

  const createdOrder = orderData[0];

  const orderItems = cartItems.map((row: any) => ({
    orderId: createdOrder.id,
    productId: row.cartItem.productId,
    quantity: row.cartItem.quantity,
    price: String(row.cartItem.price),
  }));

  await trx.insert(orderItem).values(orderItems);

  return {
    createdOrder,
    total,
    cartId: userCart[0].id,
  };
};

const insertPayment = async ({
  trx,
  provider,
  providerPaymentId,
  amount,
  orderId,
  userId,
  currency = "INR",
}: {
  trx: any;
  provider: "cash" | "razorpay" | "stripe";
  providerPaymentId: string;
  amount: number;
  orderId: string;
  userId: string;
  currency?: string;
}) => {
  await trx.insert(payment).values({
    provider,
    providerPaymentId,
    amount: String(amount),
    currency,
    status: "pending",
    orderId,
    userId,
  });
};

const deductStock = async (trx: any, orderId: string) => {
  const items = await trx
    .select()
    .from(orderItem)
    .where(eq(orderItem.orderId, orderId));

  if (!items.length) return;

  await Promise.all(
    items.map((item: any) =>
      trx
        .update(product)
        .set({
          stock: sql`GREATEST(${product.stock} - ${item.quantity}, 0)`,
        })
        .where(
          and(
            eq(product.id, item.productId),
            gte(product.stock, item.quantity),
          ),
        ),
    ),
  );
};

const confirmOrder = async ({
  trx,
  orderId,
  userId,
}: {
  trx: any;
  orderId: string;
  userId: string;
}) => {
  const [updatedOrder] = await trx
    .update(order)
    .set({ status: "confirmed" })
    .where(eq(order.id, orderId))
    .returning();

  await deductStock(trx, orderId);

  if (updatedOrder?.discountId) {
    await trx
      .update(discount)
      .set({ usedCount: sql`${discount.usedCount} + 1` })
      .where(eq(discount.id, updatedOrder.discountId));
  }

  const shipmentRow = await syncOrderShipment(trx, orderId, "confirmed");

  const userCart = await trx.select().from(cart).where(eq(cart.userId, userId));
  if (userCart[0]) {
    await trx.delete(cartItem).where(eq(cartItem.cartId, userCart[0].id));
    await redis.del(`cart:${userId}`);
  }

  const userRows = await trx
    .select({ email: userTable.email, name: userTable.name })
    .from(userTable)
    .where(eq(userTable.id, userId));

  if (userRows[0]?.email && updatedOrder) {
    sendOrderConfirmationEmail(userRows[0].email, {
      name: userRows[0].name || "Customer",
      orderId,
      totalAmount: updatedOrder.totalAmount,
      trackingNumber: shipmentRow?.trackingNumber ?? updatedOrder.shipmentId,
    }).catch((err) => console.error("Confirmation email failed:", err));
  }
};

export const createCodOrder = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { addressId, couponCode } = req.body;
  if (!addressId) throw new ApiError(400, "Please select any address");

  await dbPool.transaction(async (trx) => {
    const { createdOrder, total } = await createOrderFromCart({
      trx,
      userId: user.id,
      addressId,
      couponCode,
    });

    await insertPayment({
      trx,
      provider: "cash",
      providerPaymentId: `COD-${createdOrder.id}`,
      amount: total,
      orderId: createdOrder.id,
      userId: user.id,
    });

    await confirmOrder({ trx, orderId: createdOrder.id, userId: user.id });
  });

  res.json(new ApiResponse(201, null, "COD order created successfully"));
});

export const createRazorpayOrder = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { addressId, couponCode } = req.body;
  if (!addressId) throw new ApiError(400, "Please select any address");

  const result = await dbPool.transaction(async (trx) => {
    const { createdOrder, total } = await createOrderFromCart({
      trx,
      userId: user.id,
      addressId,
      couponCode,
    });

    const options = {
      amount: Math.floor(total * 100),
      currency: "INR",
      receipt: `RAZORPAY-${Date.now()}`,
    };

    const razorpayOrder = await RazorpayInstance.orders.create(options);

    await insertPayment({
      trx,
      provider: "razorpay",
      providerPaymentId: razorpayOrder.id,
      amount: total,
      orderId: createdOrder.id,
      userId: user.id,
    });

    return {
      orderId: createdOrder.id,
      razorpayOrderId: razorpayOrder.id,
      amount: Math.floor(total * 100),
      currency: "INR",
    };
  });
  res.json(new ApiResponse(201, result, "RazorPay order created"));
});

export const verifyRazorpayPayment = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const {
    orderId,
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  } = req.body;
  if (
    !orderId ||
    !razorpay_order_id ||
    !razorpay_payment_id ||
    !razorpay_signature
  ) {
    throw new ApiError(400, "All payment fields are required");
  }

  const body = razorpay_order_id + "|" + razorpay_payment_id;
  const expectedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
    .update(body)
    .digest("hex");
  if (expectedSignature !== razorpay_signature) {
    throw new ApiError(400, "Invalid payment signature");
  }

  await dbPool.transaction(async (trx) => {
    const existingPayment = await trx
      .select()
      .from(payment)
      .where(eq(payment.orderId, orderId));

    if (existingPayment[0]?.status === "success") {
      return;
    }

    await trx
      .update(payment)
      .set({
        status: "success",
        providerPaymentId: razorpay_payment_id,
      })
      .where(eq(payment.orderId, orderId));

    await confirmOrder({ trx, orderId, userId: user.id });
  });
  res.json(new ApiResponse(200, { orderId }, "Payment verified"));
});

export const cancelOrder = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { orderId } = req.body;
  if (!orderId) throw new ApiError(400, "Order ID is required");

  await dbPool.transaction(async (trx) => {
    const existingOrder = await trx
      .select()
      .from(order)
      .where(eq(order.id, orderId));
    if (!existingOrder[0] || existingOrder[0].userId !== user.id) {
      throw new ApiError(404, "Order not found");
    }
    if (
      existingOrder[0].status === "pending" ||
      existingOrder[0].status === "confirmed" ||
      existingOrder[0].status === "processing"
    ) {
      await trx
        .update(order)
        .set({ status: "cancelled", updatedAt: new Date() })
        .where(eq(order.id, orderId));

      if (existingOrder[0].status === "pending") {
        await trx
          .update(payment)
          .set({ status: "failed" })
          .where(eq(payment.orderId, orderId));
      } else {
        // Restore stock for already-confirmed orders
        const items = await trx
          .select()
          .from(orderItem)
          .where(eq(orderItem.orderId, orderId));
        await Promise.all(
          items.map((item: any) =>
            trx
              .update(product)
              .set({ stock: sql`${product.stock} + ${item.quantity}` })
              .where(eq(product.id, item.productId)),
          ),
        );
        await syncOrderShipment(trx, orderId, "cancelled");
      }
    } else {
      throw new ApiError(
        400,
        `Cannot cancel order with status '${existingOrder[0].status}'`,
      );
    }
  });

  res.json(new ApiResponse(200, null, "Order cancelled"));
});

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export const createStripeOrder = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");
  const { addressId, couponCode } = req.body;
  if (!addressId) throw new ApiError(400, "AddressId is required");

  const result = await dbPool.transaction(async (trx) => {
    const { createdOrder, total } = await createOrderFromCart({
      trx,
      userId: user.id,
      addressId,
      couponCode,
    });

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card", "upi", "pay_by_bank", "amazon_pay"],
      mode: "payment",
      success_url: `${process.env.FRONTEND_URL}/order-success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.FRONTEND_URL}/checkout?stripe_cancelled=true&orderId=${createdOrder.id}`,
      line_items: [
        {
          price_data: {
            currency: "INR",
            product_data: {
              name: "Kartify Order",
            },
            unit_amount: Math.round(total * 100),
          },
          quantity: 1,
        },
      ],
      metadata: {
        orderId: createdOrder.id,
      },
    });

    await insertPayment({
      trx,
      provider: "stripe",
      providerPaymentId: session.id,
      amount: total,
      orderId: createdOrder.id,
      userId: user.id,
    });
    return { url: session.url };
  });
  res.json(new ApiResponse(201, result, "Stripe session created"));
});

export const verifyStripe = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { sessionId } = req.body;
  if (!sessionId) throw new ApiError(400, "Session ID is required");

  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (!session || session.payment_status !== "paid") {
    throw new ApiError(400, "Payment verification failed");
  }

  const orderId = session.metadata?.orderId;
  if (!orderId) {
    throw new ApiError(400, "OrderId not found in stripe session");
  }

  await dbPool.transaction(async (trx) => {
    const existingPayment = await trx
      .select()
      .from(payment)
      .where(eq(payment.orderId, orderId));

    if (existingPayment[0]?.status === "success") {
      return;
    }

    await trx
      .update(payment)
      .set({
        status: "success",
        providerPaymentId: (session.payment_intent as string) || sessionId,
      })
      .where(eq(payment.orderId, orderId));
    await confirmOrder({ trx, orderId, userId: user.id });
  });

  res.json(new ApiResponse(200, { orderId }, "Payment verified successfully"));
});

export const stripeWebhook = asyncHandler(async (req, res) => {
  const sig = req.headers["stripe-signature"] as string | undefined;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event: Stripe.Event;
  if (webhookSecret && sig) {
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } else {
    event =
      typeof req.body === "string" || Buffer.isBuffer(req.body)
        ? JSON.parse(req.body.toString())
        : req.body;
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.orderId;
    if (orderId && session.payment_status === "paid") {
      await dbPool.transaction(async (trx) => {
        const existingPayment = await trx
          .select()
          .from(payment)
          .where(eq(payment.orderId, orderId));

        if (!existingPayment[0] || existingPayment[0].status === "success") {
          return;
        }

        await trx
          .update(payment)
          .set({
            status: "success",
            providerPaymentId: (session.payment_intent as string) || session.id,
          })
          .where(eq(payment.orderId, orderId));

        await confirmOrder({
          trx,
          orderId,
          userId: existingPayment[0].userId,
        });
      });
    }
  }

  return res.json({ received: true });
});

export const razorpayWebhook = asyncHandler(async (req, res) => {
  const signature = req.headers["x-razorpay-signature"] as string | undefined;
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (webhookSecret && signature) {
    const payload =
      typeof req.body === "string" || Buffer.isBuffer(req.body)
        ? req.body.toString()
        : JSON.stringify(req.body);
    const expected = crypto
      .createHmac("sha256", webhookSecret)
      .update(payload)
      .digest("hex");
    if (expected !== signature) {
      throw new ApiError(400, "Invalid Razorpay webhook signature");
    }
  }

  const body =
    typeof req.body === "string" || Buffer.isBuffer(req.body)
      ? JSON.parse(req.body.toString())
      : req.body;

  if (body?.event === "payment.captured" || body?.event === "order.paid") {
    const paymentEntity = body.payload?.payment?.entity;
    const razorpayOrderId = paymentEntity?.order_id;
    const razorpayPaymentId = paymentEntity?.id;

    if (razorpayOrderId) {
      await dbPool.transaction(async (trx) => {
        const existingPayment = await trx
          .select()
          .from(payment)
          .where(eq(payment.providerPaymentId, razorpayOrderId));

        if (!existingPayment[0] || existingPayment[0].status === "success") {
          return;
        }

        await trx
          .update(payment)
          .set({
            status: "success",
            providerPaymentId: razorpayPaymentId || razorpayOrderId,
          })
          .where(eq(payment.id, existingPayment[0].id));

        await confirmOrder({
          trx,
          orderId: existingPayment[0].orderId,
          userId: existingPayment[0].userId,
        });
      });
    }
  }

  return res.json({ received: true });
});

export const getAllOrders = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const result = await db
    .select()
    .from(order)
    .where(eq(order.userId, user.id))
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

  res.json(new ApiResponse(200, orders, "Orders fetched"));
});

export const getOrderById = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { orderId } = req.params as { orderId: string };
  if (!orderId) throw new ApiError(400, "Order Id is required");

  const result = await db
    .select()
    .from(order)
    .where(and(eq(order.id, orderId), eq(order.userId, user.id)))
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
    shipment: firstRow?.shipment ?? null,
    items,
  };
  res.json(new ApiResponse(200, orderData, "Order fetched"));
});

export const getAllSellerOrders = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const sellerData = await db
    .select()
    .from(seller)
    .where(eq(seller.userId, user.id));

  if (!sellerData[0]) {
    throw new ApiError(401, "Seller does not exist");
  }

  const result = await db
    .select()
    .from(orderItem)
    .innerJoin(product, eq(orderItem.productId, product.id))
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .leftJoin(payment, eq(payment.orderId, order.id))
    .where(eq(product.sellerId, sellerData[0].id))
    .orderBy(desc(order.createdAt));

  if (!result.length) {
    return res.json(new ApiResponse(200, [], "No orders found"));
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
      if (!existingItems.some((i: any) => i.id === row.order_item.id)) {
        existingItems.push({
          ...row.order_item,
          product: row.product,
        });
      }
    }
  }
  const orders = Array.from(orderMap.values());

  res.json(new ApiResponse(200, orders, "Seller orders fetched"));
});

export const getSellerOrderById = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { orderId } = req.params as { orderId: string };
  if (!orderId) throw new ApiError(400, "Order ID is required");

  const sellerData = await db
    .select()
    .from(seller)
    .where(eq(seller.userId, user.id));
  if (!sellerData[0]) {
    throw new ApiError(401, "Seller does not exist");
  }

  const result = await db
    .select()
    .from(orderItem)
    .innerJoin(product, eq(orderItem.productId, product.id))
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .leftJoin(payment, eq(payment.orderId, order.id))
    .where(and(eq(order.id, orderId), eq(product.sellerId, sellerData[0].id)));

  if (!result.length) {
    throw new ApiError(
      404,
      "Order not found or you don't have access to this order",
    );
  }

  const firstRow = result[0];
  const orderData = {
    ...firstRow?.order,
    paymentMethod: firstRow?.payment?.provider ?? null,
    items: result.map((row) => ({
      ...row.order_item,
      product: row.product,
    })),
  };

  res.json(new ApiResponse(200, orderData, "Seller order fetched"));
});

export const updateSellerOrderStatus = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { orderId } = req.params as { orderId: string };
  const { status } = req.body;

  if (!orderId) throw new ApiError(400, "Order ID is required");
  if (!status) throw new ApiError(400, "Status is required");

  const sellerData = await db
    .select()
    .from(seller)
    .where(eq(seller.userId, user.id));
  if (!sellerData[0]) {
    throw new ApiError(401, "Seller does not exist");
  }

  // Verify seller has access to this order before updating
  const checkAccess = await db
    .select({ id: order.id, status: order.status })
    .from(orderItem)
    .innerJoin(product, eq(orderItem.productId, product.id))
    .innerJoin(order, eq(orderItem.orderId, order.id))
    .where(and(eq(order.id, orderId), eq(product.sellerId, sellerData[0].id)))
    .limit(1);

  if (!checkAccess.length || !checkAccess[0]) {
    throw new ApiError(
      404,
      "Order not found or you don't have access to update it",
    );
  }

  assertOrderTransition(checkAccess[0].status, status);

  const updatedOrder = await dbPool.transaction(async (trx) => {
    const result = await trx
      .update(order)
      .set({ status, updatedAt: new Date() })
      .where(eq(order.id, orderId))
      .returning();

    await syncOrderShipment(trx, orderId, status);
    return result[0];
  });

  if (updatedOrder?.userId) {
    const buyer = await db
      .select({ email: userTable.email, name: userTable.name })
      .from(userTable)
      .where(eq(userTable.id, updatedOrder.userId));
    if (buyer[0]?.email) {
      sendOrderStatusEmail(buyer[0].email, {
        name: buyer[0].name || "Customer",
        orderId,
        status,
        trackingNumber: updatedOrder.shipmentId,
      }).catch((err) => console.error("Status email failed:", err));
    }
  }

  res.json(new ApiResponse(200, updatedOrder, "Order status updated"));
});
