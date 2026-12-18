import { eq } from "drizzle-orm";
import { shipment } from "../models/shipment.js";
import { order } from "../models/order.js";
import { ApiError } from "./ApiError.js";

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  pending: ["confirmed", "processing", "cancelled"],
  confirmed: ["processing", "shipped", "cancelled"],
  processing: ["shipped", "in_transit", "cancelled"],
  shipped: ["in_transit", "delivered"],
  in_transit: ["delivered"],
  delivered: ["returned"],
  cancelled: [],
  returned: [],
};

export const assertOrderTransition = (
  currentStatus: string,
  nextStatus: string,
) => {
  if (currentStatus === nextStatus) return;
  const allowed = ALLOWED_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw new ApiError(
      400,
      `Cannot change order status from '${currentStatus}' to '${nextStatus}'`,
    );
  }
};

type ShipmentStatus =
  | "processing"
  | "shipped"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "failed";

const ORDER_TO_SHIPMENT_STATUS: Record<string, ShipmentStatus> = {
  confirmed: "processing",
  processing: "processing",
  shipped: "shipped",
  in_transit: "in_transit",
  delivered: "delivered",
  cancelled: "failed",
  returned: "failed",
};

/**
 * Creates or updates the shipment record for an order and syncs order.shipmentId.
 */
export const syncOrderShipment = async (
  trx: any,
  orderId: string,
  orderStatus: string,
) => {
  const mappedStatus = ORDER_TO_SHIPMENT_STATUS[orderStatus];
  if (!mappedStatus) return null;

  const existing = await trx
    .select()
    .from(shipment)
    .where(eq(shipment.orderId, orderId));

  const now = new Date();

  if (!existing[0]) {
    const trackingNumber = `KRT-${orderId.slice(0, 8).toUpperCase()}-${Math.floor(
      1000 + Math.random() * 9000,
    )}`;

    const [created] = await trx
      .insert(shipment)
      .values({
        trackingNumber,
        status: mappedStatus,
        orderId,
        shippedAt:
          mappedStatus === "shipped" ||
          mappedStatus === "in_transit" ||
          mappedStatus === "delivered"
            ? now
            : null,
        deliveredAt: mappedStatus === "delivered" ? now : null,
      })
      .returning();

    if (created) {
      await trx
        .update(order)
        .set({ shipmentId: created.trackingNumber })
        .where(eq(order.id, orderId));
    }

    return created;
  }

  const current = existing[0];
  const updates: Partial<typeof shipment.$inferInsert> = {
    status: mappedStatus,
  };

  if (
    (mappedStatus === "shipped" || mappedStatus === "in_transit") &&
    !current.shippedAt
  ) {
    updates.shippedAt = now;
  }

  if (mappedStatus === "delivered" && !current.deliveredAt) {
    if (!current.shippedAt) updates.shippedAt = now;
    updates.deliveredAt = now;
  }

  const [updated] = await trx
    .update(shipment)
    .set(updates)
    .where(eq(shipment.id, current.id))
    .returning();

  return updated;
};
