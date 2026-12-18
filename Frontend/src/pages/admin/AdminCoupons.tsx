import { useCallback, useEffect, useState } from "react";
import { api } from "@/utils/Axios";
import type { Discount } from "@/types/type";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LoadingPage } from "@/components/LoadingPage";
import { toast } from "sonner";
import { Plus, Tag, Trash2, Power } from "lucide-react";

export const AdminCoupons = () => {
  const [coupons, setCoupons] = useState<Discount[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<"percentage" | "flat">(
    "percentage",
  );
  const [value, setValue] = useState("");
  const [minOrderAmount, setMinOrderAmount] = useState("0");
  const [usageLimit, setUsageLimit] = useState("");
  const [endDate, setEndDate] = useState("");

  const fetchCoupons = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/coupon", { withCredentials: true });
      setCoupons(res.data?.data ?? []);
    } catch {
      toast.error("Failed to fetch coupons");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCoupons();
  }, [fetchCoupons]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !value) {
      toast.error("Code and value are required");
      return;
    }
    try {
      setSubmitting(true);
      await api.post(
        "/coupon",
        {
          code: code.trim().toUpperCase(),
          description: description.trim() || undefined,
          discountType,
          value: Number(value),
          minOrderAmount: Number(minOrderAmount || 0),
          usageLimit: usageLimit ? Number(usageLimit) : undefined,
          endDate: endDate || undefined,
        },
        { withCredentials: true },
      );
      toast.success("Coupon created");
      setCode("");
      setDescription("");
      setValue("");
      setMinOrderAmount("0");
      setUsageLimit("");
      setEndDate("");
      fetchCoupons();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Failed to create coupon";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (id: string) => {
    try {
      await api.patch(`/coupon/${id}/toggle`, {}, { withCredentials: true });
      toast.success("Coupon status updated");
      fetchCoupons();
    } catch {
      toast.error("Failed to update coupon");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/coupon/${id}`, { withCredentials: true });
      toast.success("Coupon deleted");
      fetchCoupons();
    } catch {
      toast.error("Failed to delete coupon");
    }
  };

  if (loading) return <LoadingPage />;

  return (
    <div className="space-y-8 p-8">
      <div>
        <h1 className="text-primary text-3xl font-bold tracking-tight">
          Coupons & Discounts
        </h1>
        <p className="text-muted-foreground mt-1">
          Create and manage promotional discount codes for customers.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[380px_1fr]">
        <Card className="h-fit rounded-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Plus className="text-primary h-5 w-5" />
              Create New Coupon
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="coupon-code">Coupon Code</Label>
                <Input
                  id="coupon-code"
                  placeholder="WELCOME15"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Type</Label>
                  <Select
                    value={discountType}
                    onValueChange={(v) =>
                      setDiscountType(v as "percentage" | "flat")
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="percentage">Percentage (%)</SelectItem>
                      <SelectItem value="flat">Flat (₹)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="coupon-value">
                    Value {discountType === "percentage" ? "(%)" : "(₹)"}
                  </Label>
                  <Input
                    id="coupon-value"
                    type="number"
                    min="1"
                    max={discountType === "percentage" ? "100" : undefined}
                    placeholder={discountType === "percentage" ? "15" : "200"}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="min-order">Min Order (₹)</Label>
                  <Input
                    id="min-order"
                    type="number"
                    min="0"
                    value={minOrderAmount}
                    onChange={(e) => setMinOrderAmount(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="usage-limit">Usage Limit</Label>
                  <Input
                    id="usage-limit"
                    type="number"
                    min="1"
                    placeholder="Unlimited"
                    value={usageLimit}
                    onChange={(e) => setUsageLimit(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="end-date">Expiry Date (Optional)</Label>
                <Input
                  id="end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="description">Description (Optional)</Label>
                <Input
                  id="description"
                  placeholder="15% off on orders above ₹500"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <Button type="submit" disabled={submitting} className="w-full">
                {submitting ? "Creating..." : "Create Coupon"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-4">
          {coupons.length === 0 ? (
            <Card className="rounded-2xl border-dashed p-12 text-center">
              <Tag className="text-muted-foreground mx-auto mb-3 h-10 w-10 opacity-50" />
              <p className="font-medium">No coupons created yet</p>
              <p className="text-muted-foreground text-sm">
                Create your first promotional coupon on the left.
              </p>
            </Card>
          ) : (
            coupons.map((c) => (
              <Card key={c.id} className="rounded-2xl">
                <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2.5">
                      <span className="bg-primary/10 text-primary rounded-lg px-2.5 py-1 font-mono text-sm font-bold">
                        {c.code}
                      </span>
                      <Badge variant={c.isActive ? "default" : "secondary"}>
                        {c.isActive ? "Active" : "Inactive"}
                      </Badge>
                      <Badge variant="outline">
                        {c.discountType === "percentage"
                          ? `${c.value}% OFF`
                          : `₹${c.value} OFF`}
                      </Badge>
                    </div>
                    {c.description && (
                      <p className="text-muted-foreground text-sm">
                        {c.description}
                      </p>
                    )}
                    <div className="text-muted-foreground flex flex-wrap gap-4 text-xs">
                      <span>
                        Min Order: ₹
                        {Number(c.minOrderAmount).toLocaleString("en-IN")}
                      </span>
                      <span>
                        Used: {c.usedCount}
                        {c.usageLimit ? ` / ${c.usageLimit}` : " (Unlimited)"}
                      </span>
                      {c.endDate && (
                        <span>
                          Expires:{" "}
                          {new Date(c.endDate).toLocaleDateString("en-IN")}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggle(c.id)}
                    >
                      <Power className="mr-1.5 h-3.5 w-3.5" />
                      {c.isActive ? "Deactivate" : "Activate"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:bg-destructive/10"
                      onClick={() => handleDelete(c.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminCoupons;
