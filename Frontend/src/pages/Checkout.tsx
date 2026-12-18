import { CartItem } from "@/components/cartItem";
import { LoadingPage } from "@/components/LoadingPage";
import { PaymentSummary } from "@/components/paymentSummary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { Discount } from "@/types/type";
import { api } from "@/utils/Axios";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import {
  MapPin,
  ShieldCheck,
  CreditCard,
  Wallet,
  Banknote,
  Tag,
  X,
  CheckCircle2,
} from "lucide-react";
import { useGetCartItemQuery, cartApi } from "@/redux/cart/cartApi";
import { useGetAddressQuery } from "@/redux/address/addressApi";
import { useDispatch } from "react-redux";

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Razorpay: any;
  }
}

export const Checkout = () => {
  const navigate = useNavigate();
  const [addressId, setAddressId] = useState<string | null>(null);
  const [loadingPayment, setLoadingPayment] = useState<boolean>(false);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
  } | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [availableCoupons, setAvailableCoupons] = useState<Discount[]>([]);
  const dispatch = useDispatch();

  const { data: cart, isLoading: ItemLoading } = useGetCartItemQuery();
  const { data: addresses = [], isLoading: loadingAddress } =
    useGetAddressQuery();

  const subTotal = useMemo(
    () =>
      Number(
        (
          cart?.reduce(
            (acc, item) =>
              acc +
              Number(item.cart_item.quantity) * Number(item.cart_item.price),
            0,
          ) || 0
        ).toFixed(2),
      ),
    [cart],
  );

  useEffect(() => {
    if (cart && cart.length < 1) {
      navigate("/products");
    }
  }, [cart, navigate]);

  useEffect(() => {
    if (!addressId && addresses.length > 0) {
      const def = addresses.find((a) => a.isDefault) || addresses[0];
      if (def) setAddressId(def.id);
    }
  }, [addresses, addressId]);

  useEffect(() => {
    const fetchActiveCoupons = async () => {
      try {
        const res = await api.get("/coupon/active", { withCredentials: true });
        setAvailableCoupons(res.data?.data ?? []);
      } catch {
        // optional
      }
    };
    fetchActiveCoupons();
  }, []);

  const handleApplyCoupon = async (codeOverride?: string) => {
    const code = (codeOverride ?? couponInput).trim().toUpperCase();
    if (!code) {
      toast.error("Please enter a coupon code");
      return;
    }
    try {
      setApplyingCoupon(true);
      const res = await api.post(
        "/coupon/apply",
        { code, subTotal },
        { withCredentials: true },
      );
      const data = res.data?.data;
      setAppliedCoupon({
        code: data.coupon.code,
        discountAmount: data.discountAmount,
      });
      setCouponInput(data.coupon.code);
      toast.success(`Coupon ${data.coupon.code} applied!`);
    } catch (error: unknown) {
      const msg =
        (error as { response?: { data?: { message?: string } } })?.response
          ?.data?.message || "Invalid coupon";
      toast.error(msg);
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput("");
  };

  const loadRazorpayScript = () => {
    return new Promise((resolve) => {
      if (window.Razorpay) return resolve(true);
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleCOD = async () => {
    if (!addressId) {
      toast.error("Select your address");
      return;
    }
    try {
      setLoadingPayment(true);
      await api.post(
        "/order/cash",
        { addressId, couponCode: appliedCoupon?.code },
        { withCredentials: true },
      );
      dispatch(cartApi.util.invalidateTags(["Cart"]));
      toast.success("Order Placed successfully");
      navigate("/order-success");
    } catch (error) {
      toast.error("Something went wrong");
    } finally {
      setLoadingPayment(false);
    }
  };

  const handleRazorpay = async () => {
    if (!addressId) {
      toast.error("Select your address");
      return;
    }
    try {
      setLoadingPayment(true);
      const isLoaded = await loadRazorpayScript();
      if (!isLoaded) {
        toast.error("Razorpay SDK failed to load. Are you online?");
        setLoadingPayment(false);
        return;
      }

      const response = await api.post(
        "/order/razorpay/create",
        { addressId, couponCode: appliedCoupon?.code },
        { withCredentials: true },
      );
      const { orderId, razorpayOrderId, amount, currency } = response.data.data;

      const options = {
        key: import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: amount,
        currency,
        name: "Kartify",
        description: "Premium E-commerce Experience",
        order_id: razorpayOrderId,
        theme: {
          color: "#0F172A", // using a darker premium color
        },
        handler: async (paymentResponse: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const params = new URLSearchParams({
            rzp_order_id: paymentResponse.razorpay_order_id,
            rzp_payment_id: paymentResponse.razorpay_payment_id,
            rzp_signature: paymentResponse.razorpay_signature,
            order_id: orderId,
          });
          setLoadingPayment(false);
          dispatch(cartApi.util.invalidateTags(["Cart"]));
          navigate(`/order-success?${params.toString()}`);
        },
        modal: {
          ondismiss: async () => {
            setLoadingPayment(false);
            toast.warning("Payment cancelled");
            try {
              await api.post(
                "/order/razorpay/cancel",
                { orderId },
                { withCredentials: true },
              );
            } catch (e) {
              console.error("Failed to cancel order", e);
            }
          },
        },
      };
      const razorpay = new window.Razorpay(options);
      razorpay.open();
    } catch (error) {
      setLoadingPayment(false);
      toast.error("Something went wrong");
    }
  };

  const handleStripe = async () => {
    if (!addressId) {
      toast.error("Select your address");
      return;
    }
    try {
      setLoadingPayment(true);
      const response = await api.post(
        "/order/stripe/create",
        { addressId, couponCode: appliedCoupon?.code },
        { withCredentials: true },
      );
      if (response.data.data && response.data.data.url) {
        toast.success("Redirecting to Stripe...");
        window.location.href = response.data.data.url;
      } else {
        toast.error("Failed to create payment session");
      }
    } catch (error) {
      console.error(error);
      toast.error("Something went wrong");
    } finally {
      setLoadingPayment(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cancelled = params.get("stripe_cancelled");
    const orderId = params.get("orderId");

    if (cancelled && orderId) {
      api
        .post("/order/stripe/cancel", { orderId }, { withCredentials: true })
        .then(() => toast.warning("Payment cancelled"))
        .catch(console.error);

      window.history.replaceState({}, "", "/checkout");
    }
  }, []);

  if (ItemLoading && !cart) {
    return <LoadingPage />;
  }

  return (
    <div className="bg-muted/20 min-h-screen pb-20">
      {/* Page Header */}
      <div className="bg-background border-border/50 mb-10 border-b px-6 py-10">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div>
            <h1 className="text-foreground mb-1 flex items-center gap-2 text-3xl font-bold tracking-tight">
              Secure Checkout <ShieldCheck className="text-primary h-6 w-6" />
            </h1>
            <p className="text-muted-foreground">
              Complete your purchase securely.
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-6">
        <div className="grid gap-8 lg:grid-cols-[1fr_400px]">
          {/* Left Section */}
          <div className="space-y-8">
            {/* Step 1: Delivery Address */}
            <Card className="bg-background/80 overflow-hidden rounded-3xl border-none shadow-sm backdrop-blur-sm">
              <CardHeader className="border-border/50 bg-muted/20 flex flex-row items-center justify-between border-b pb-4">
                <div>
                  <CardTitle className="flex items-center gap-2 text-lg font-semibold">
                    <div className="bg-primary/10 text-primary rounded-lg p-1.5">
                      <MapPin className="h-4 w-4" />
                    </div>
                    1. Delivery Address
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Select where you'd like us to deliver your order.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl"
                  onClick={() => navigate("/add-address")}
                >
                  + Add New
                </Button>
              </CardHeader>
              <CardContent className="p-6">
                {loadingAddress ? (
                  <div className="flex flex-col gap-3 py-4">
                    <div className="bg-muted/50 h-20 w-full animate-pulse rounded-2xl"></div>
                    <div className="bg-muted/50 h-20 w-full animate-pulse rounded-2xl"></div>
                  </div>
                ) : addresses.length === 0 ? (
                  <div className="border-border/60 bg-muted/30 flex flex-col items-center justify-center rounded-2xl border border-dashed p-8 text-center">
                    <MapPin className="text-muted-foreground mb-3 h-10 w-10 opacity-50" />
                    <p className="text-foreground mb-1 font-medium">
                      No saved addresses
                    </p>
                    <p className="text-muted-foreground mb-4 text-sm">
                      Please add an address to continue checkout
                    </p>
                    <Button
                      onClick={() => navigate("/user")}
                      className="rounded-xl px-6"
                    >
                      Go to Profile to Add Address
                    </Button>
                  </div>
                ) : (
                  <RadioGroup
                    value={addressId ?? ""}
                    onValueChange={(id) => setAddressId(id)}
                    className="grid gap-4 sm:grid-cols-2"
                  >
                    {addresses.slice(0, 4).map((item) => (
                      <Label
                        key={item.id}
                        htmlFor={item.id}
                        className={`hover:bg-muted/30 cursor-pointer rounded-2xl border-2 p-5 transition-all ${
                          addressId === item.id
                            ? "border-primary bg-primary/5 shadow-sm"
                            : "border-border/50 bg-background"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <RadioGroupItem
                            value={item.id}
                            id={item.id}
                            className="mt-1"
                          />
                          <div className="flex-1 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-foreground line-clamp-1 text-sm font-semibold">
                                {item.name}
                              </p>
                              {item.isDefault && (
                                <Badge
                                  variant="secondary"
                                  className="h-4 py-0 text-[10px] font-bold uppercase"
                                >
                                  Default
                                </Badge>
                              )}
                            </div>
                            <p className="text-muted-foreground text-xs font-medium">
                              {item.recipientName} • {item.phone}
                            </p>
                            <p className="text-muted-foreground line-clamp-2 text-xs leading-relaxed">
                              {item.address}, {item.city}, {item.state}{" "}
                              {item.postalCode}
                            </p>
                          </div>
                        </div>
                      </Label>
                    ))}
                  </RadioGroup>
                )}
              </CardContent>
            </Card>

            {/* Step 2: Order Items */}
            <Card className="bg-background/80 overflow-hidden rounded-3xl border-none shadow-sm backdrop-blur-sm">
              <CardHeader className="border-border/50 bg-muted/20 border-b pb-4">
                <CardTitle className="flex items-center gap-2 text-lg font-semibold">
                  <div className="bg-primary/10 text-primary rounded-lg p-1.5">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                      <path d="M3 6h18" />
                      <path d="M16 10a4 4 0 0 1-8 0" />
                    </svg>
                  </div>
                  2. Review Order Items ({cart?.length || 0})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 p-6">
                {cart?.map((item) => (
                  <CartItem key={item.product.id} item={item} />
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Right Section - Coupon -> Summary -> Payment */}
          <div className="relative">
            <div className="sticky top-24 space-y-6">
              <Card className="bg-background/80 overflow-hidden rounded-3xl border-none shadow-sm backdrop-blur-sm">
                <CardHeader className="border-border/50 bg-muted/20 border-b pb-4">
                  <CardTitle className="flex items-center gap-2 text-lg font-semibold">
                    <div className="bg-primary/10 text-primary rounded-lg p-1.5">
                      <Tag className="h-4 w-4" />
                    </div>
                    Discount Coupon
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 p-6">
                  {appliedCoupon ? (
                    <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        <div>
                          <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                            {appliedCoupon.code}
                          </p>
                          <p className="text-xs text-emerald-600 dark:text-emerald-300">
                            Saving ₹
                            {appliedCoupon.discountAmount.toLocaleString(
                              "en-IN",
                            )}
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={handleRemoveCoupon}
                        className="h-8 w-8 rounded-full"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Input
                        placeholder="Enter coupon code"
                        value={couponInput}
                        onChange={(e) =>
                          setCouponInput(e.target.value.toUpperCase())
                        }
                        className="rounded-xl uppercase"
                      />
                      <Button
                        type="button"
                        onClick={() => handleApplyCoupon()}
                        disabled={applyingCoupon || !couponInput.trim()}
                        className="rounded-xl"
                      >
                        {applyingCoupon ? "..." : "Apply"}
                      </Button>
                    </div>
                  )}

                  {!appliedCoupon && availableCoupons.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-muted-foreground text-xs font-medium">
                        Available coupons:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {availableCoupons.slice(0, 4).map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => handleApplyCoupon(c.code)}
                            className="border-primary/30 bg-primary/5 hover:bg-primary/10 text-primary rounded-lg border border-dashed px-2.5 py-1 text-xs font-semibold transition-colors"
                          >
                            {c.code} (
                            {c.discountType === "percentage"
                              ? `${c.value}% OFF`
                              : `₹${c.value} OFF`}
                            )
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              <PaymentSummary
                cart={cart ?? []}
                discountAmount={appliedCoupon?.discountAmount ?? 0}
                couponCode={appliedCoupon?.code}
              />

              <Card className="bg-background/80 overflow-hidden rounded-3xl border-none shadow-sm backdrop-blur-sm">
                <CardHeader className="border-border/50 bg-muted/20 border-b pb-4">
                  <CardTitle className="flex items-center gap-2 text-lg font-semibold">
                    <div className="bg-primary/10 text-primary rounded-lg p-1.5">
                      <CreditCard className="h-4 w-4" />
                    </div>
                    3. Payment Method
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="flex flex-col gap-3">
                    <Button
                      variant="outline"
                      onClick={() => handleCOD()}
                      disabled={loadingPayment || !addressId}
                      className="border-border/50 hover:bg-muted/50 h-14 justify-start rounded-xl px-4 text-left font-medium"
                    >
                      <Banknote className="mr-3 h-5 w-5 text-emerald-600" />
                      Cash on Delivery (COD)
                    </Button>

                    <Button
                      variant="outline"
                      onClick={() => handleStripe()}
                      disabled={loadingPayment || !addressId}
                      className="border-border/50 hover:bg-muted/50 h-14 justify-start rounded-xl px-4 text-left font-medium"
                    >
                      <Wallet className="mr-3 h-5 w-5 text-indigo-600" />
                      Pay with Stripe
                    </Button>

                    <Button
                      variant="outline"
                      onClick={() => handleRazorpay()}
                      disabled={loadingPayment || !addressId}
                      className="border-border/50 hover:bg-muted/50 h-14 justify-start rounded-xl px-4 text-left font-medium"
                    >
                      <CreditCard className="mr-3 h-5 w-5 text-blue-600" />
                      Pay with Razorpay
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Checkout;
