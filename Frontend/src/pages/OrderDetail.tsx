import { LoadingPage } from "@/components/LoadingPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import type { Order, OrderItem } from "@/types/type";
import { api } from "@/utils/Axios";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Package,
  CreditCard,
  ArrowLeft,
  Calendar,
  Hash,
  Truck,
  CheckCircle2,
  XCircle,
  Printer,
} from "lucide-react";
import { toast } from "sonner";

const statusConfig: Record<string, { label: string; className: string }> = {
  pending: {
    label: "Pending",
    className: "bg-yellow-100 text-yellow-800 border-yellow-200",
  },
  confirmed: {
    label: "Confirmed",
    className: "bg-blue-100 text-blue-800 border-blue-200",
  },
  processing: {
    label: "Processing",
    className: "bg-purple-100 text-purple-800 border-purple-200",
  },
  shipped: {
    label: "Shipped",
    className: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
  in_transit: {
    label: "In Transit",
    className: "bg-primary/15 text-primary border-primary/20",
  },
  delivered: {
    label: "Delivered",
    className: "bg-green-100 text-green-800 border-green-200",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-red-100 text-red-800 border-red-200",
  },
  returned: {
    label: "Returned",
    className: "bg-gray-100 text-gray-800 border-gray-200",
  },
};

const formatDate = (dateStr: string) => {
  return new Date(dateStr).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const OrderDetail = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [cancelling, setCancelling] = useState<boolean>(false);

  const fetchOrder = useCallback(async () => {
    try {
      setLoading(true);
      const result = await api.get(`/order/${orderId}`, {
        withCredentials: true,
      });
      setOrder(result.data.data);
    } catch {
      navigate("/orders");
    } finally {
      setLoading(false);
    }
  }, [orderId, navigate]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  const handlePrintInvoice = () => {
    if (!order) return;
    const shortId = order.id.slice(0, 8).toUpperCase();
    const itemTotal = order.items?.reduce(
      (sum, item) => sum + Number(item.price) * item.quantity,
      0,
    );
    const deliveryFee = itemTotal > 400 ? 0 : 60;
    const gst = Number((itemTotal * 0.18).toFixed(2));
    const rowsHtml = (order.items || [])
      .map(
        (item) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #e4e4e7;">${item.product?.name || "Product"}</td>
        <td style="padding:8px;border-bottom:1px solid #e4e4e7;text-align:center;">${item.quantity}</td>
        <td style="padding:8px;border-bottom:1px solid #e4e4e7;text-align:right;">₹${Number(item.price).toLocaleString("en-IN")}</td>
        <td style="padding:8px;border-bottom:1px solid #e4e4e7;text-align:right;">₹${(Number(item.price) * item.quantity).toLocaleString("en-IN")}</td>
      </tr>`,
      )
      .join("");

    const win = window.open("", "_blank", "width=800,height=700");
    if (!win) {
      toast.error("Please allow popups to download/print invoice");
      return;
    }
    win.document.write(`
      <html>
        <head><title>Kartify Invoice #${shortId}</title></head>
        <body style="font-family:sans-serif;padding:32px;color:#18181b;max-width:720px;margin:auto;">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #D85A30;padding-bottom:16px;margin-bottom:24px;">
            <div>
              <h1 style="margin:0;color:#D85A30;">Kartify</h1>
              <p style="margin:4px 0 0;font-size:12px;color:#71717a;">Tax Invoice</p>
            </div>
            <div style="text-align:right;font-size:13px;">
              <div><strong>Order #:</strong> ${shortId}</div>
              <div><strong>Date:</strong> ${formatDate(order.createdAt)}</div>
              <div><strong>Status:</strong> ${order.status.toUpperCase()}</div>
            </div>
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px;">
            <thead>
              <tr style="background:#f4f4f5;">
                <th style="padding:8px;text-align:left;">Item</th>
                <th style="padding:8px;text-align:center;">Qty</th>
                <th style="padding:8px;text-align:right;">Price</th>
                <th style="padding:8px;text-align:right;">Amount</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <div style="margin-left:auto;max-width:260px;font-size:14px;">
            <div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span>Items Total:</span><span>₹${itemTotal.toLocaleString("en-IN")}</span></div>
            <div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span>GST (18%):</span><span>₹${gst.toLocaleString("en-IN")}</span></div>
            <div style="display:flex;justify-content:space-between;margin-bottom:10px;"><span>Delivery:</span><span>${deliveryFee === 0 ? "FREE" : `₹${deliveryFee}`}</span></div>
            <div style="display:flex;justify-content:space-between;font-weight:bold;font-size:16px;border-top:1px solid #d4d4d8;padding-top:8px;"><span>Total:</span><span>₹${Number(order.totalAmount).toLocaleString("en-IN")}</span></div>
          </div>
          <script>window.onload = () => { window.print(); }</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  const handleCancelOrder = async () => {
    if (!order) return;
    try {
      setCancelling(true);
      await api.post(
        "/order/cancel",
        { orderId: order.id },
        { withCredentials: true },
      );
      toast.success("Order cancelled successfully");
      fetchOrder();
    } catch (error: unknown) {
      const msg =
        (error as { response?: { data?: { message?: string } } })?.response
          ?.data?.message || "Failed to cancel order";
      toast.error(msg);
    } finally {
      setCancelling(false);
    }
  };

  if (loading) return <LoadingPage />;
  if (!order) return null;

  const status = statusConfig[order.status] ?? {
    label: order.status,
    className: "bg-gray-100 text-gray-800",
  };

  const itemTotal = order.items?.reduce(
    (sum, item) => sum + Number(item.price) * item.quantity,
    0,
  );
  const deliveryFee = itemTotal > 400 ? 0 : 60;
  const gst = Number((itemTotal * 0.18).toFixed(2));

  const trackingSteps = [
    { key: "confirmed", label: "Confirmed" },
    { key: "processing", label: "Processing" },
    { key: "shipped", label: "Shipped" },
    { key: "in_transit", label: "In Transit" },
    { key: "delivered", label: "Delivered" },
  ];
  const currentStepIndex = trackingSteps.findIndex(
    (s) => s.key === order.status,
  );
  const isCancelledOrReturned =
    order.status === "cancelled" || order.status === "returned";
  const canCancel =
    order.status === "pending" ||
    order.status === "confirmed" ||
    order.status === "processing";

  return (
    <div className="bg-muted/40 min-h-screen px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/orders")}
              className="rounded-full"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-foreground text-2xl font-bold">
                Order Details
              </h1>
              <p className="text-muted-foreground font-mono text-xs">
                #{order.id.slice(0, 8).toUpperCase()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handlePrintInvoice}>
              <Printer className="mr-1.5 h-4 w-4" /> Invoice
            </Button>
            {canCancel && (
              <Button
                variant="destructive"
                size="sm"
                disabled={cancelling}
                onClick={handleCancelOrder}
              >
                {cancelling ? "Cancelling..." : "Cancel Order"}
              </Button>
            )}
          </div>
        </div>

        {/* Status & Shipment Tracking Card */}
        <Card className="bg-background rounded-xl border">
          <CardContent className="space-y-6 p-6">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-muted-foreground text-xs">Order Status</p>
                <Badge
                  variant="outline"
                  className={`px-3 py-1 text-sm font-medium ${status.className}`}
                >
                  {status.label}
                </Badge>
              </div>
              <div className="space-y-1 text-right">
                <p className="text-muted-foreground flex items-center justify-end gap-1 text-xs">
                  <Calendar className="h-3 w-3" /> Placed on
                </p>
                <p className="text-sm font-medium">
                  {formatDate(order.createdAt)}
                </p>
              </div>
            </div>

            {isCancelledOrReturned ? (
              <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
                <XCircle className="h-5 w-5 shrink-0" />
                <p className="text-sm font-medium">
                  This order has been {order.status}.
                </p>
              </div>
            ) : (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground flex items-center gap-1.5 font-medium">
                    <Truck className="h-3.5 w-3.5" /> Shipment Progress
                  </span>
                  {(order.shipment?.trackingNumber || order.shipmentId) && (
                    <span className="font-mono font-semibold">
                      Tracking:{" "}
                      {order.shipment?.trackingNumber || order.shipmentId}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-2">
                  {trackingSteps.map((step, idx) => {
                    const completed =
                      currentStepIndex >= idx || order.status === "delivered";
                    return (
                      <div
                        key={step.key}
                        className="flex flex-col items-center gap-1.5 text-center"
                      >
                        <div
                          className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs font-semibold transition-colors ${
                            completed
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-muted text-muted-foreground"
                          }`}
                        >
                          {completed ? (
                            <CheckCircle2 className="h-4 w-4" />
                          ) : (
                            idx + 1
                          )}
                        </div>
                        <span
                          className={`text-[11px] font-medium ${
                            completed
                              ? "text-foreground"
                              : "text-muted-foreground"
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Order Items */}
        <Card className="bg-background rounded-xl border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base font-medium">
              <Package className="h-4 w-4" />
              Items ({order.items?.length})
            </CardTitle>
          </CardHeader>
          <Separator />
          <CardContent className="p-0">
            {order.items?.map((item: OrderItem, index: number) => (
              <div key={item.id}>
                <div className="flex gap-4 p-4">
                  {/* Product Image */}
                  <div className="bg-muted h-20 w-20 shrink-0 overflow-hidden rounded-lg border">
                    {item.product?.image?.[0] ? (
                      <img
                        src={item.product.image[0]}
                        alt={item.product.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Package className="text-muted-foreground h-6 w-6" />
                      </div>
                    )}
                  </div>

                  {/* Product Info */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-foreground truncate text-sm font-medium">
                      {item.product?.name}
                    </p>
                    <p className="text-muted-foreground line-clamp-1 text-xs">
                      {item.product?.description}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      Qty: {item.quantity}
                    </p>
                  </div>

                  {/* Price */}
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold">
                      ₹
                      {(Number(item.price) * item.quantity).toLocaleString(
                        "en-IN",
                      )}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      ₹{Number(item.price).toLocaleString("en-IN")} each
                    </p>
                  </div>
                </div>
                {index < order.items.length - 1 && <Separator />}
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Price Breakdown */}
        <Card className="bg-background rounded-xl border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base font-medium">
              <CreditCard className="h-4 w-4" />
              Price Details
            </CardTitle>
          </CardHeader>
          <Separator />
          <CardContent className="space-y-3 p-4">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Item Total</span>
              <span>₹{itemTotal?.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">GST (18%)</span>
              <span>₹{gst?.toLocaleString("en-IN")}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Delivery Fee</span>
              <span
                className={
                  deliveryFee === 0 ? "font-medium text-green-600" : ""
                }
              >
                {deliveryFee === 0 ? "FREE" : `₹${deliveryFee}`}
              </span>
            </div>
            <Separator />
            <div className="flex justify-between text-base font-semibold">
              <span>Total</span>
              <span>₹{Number(order.totalAmount).toLocaleString("en-IN")}</span>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <CreditCard className="text-muted-foreground h-3.5 w-3.5" />
              <span className="text-muted-foreground text-xs capitalize">
                Paid via {order.paymentMethod ?? "—"}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Order Info */}
        <Card className="bg-background rounded-xl border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base font-medium">
              <Hash className="h-4 w-4" />
              Order Info
            </CardTitle>
          </CardHeader>
          <Separator />
          <CardContent className="space-y-3 p-4">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Order ID</span>
              <span className="font-mono text-xs">{order.id}</span>
            </div>
            {order.shipmentId && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Shipment ID</span>
                <span className="font-mono text-xs">{order.shipmentId}</span>
              </div>
            )}
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Last Updated</span>
              <span>{formatDate(order.updatedAt)}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default OrderDetail;
