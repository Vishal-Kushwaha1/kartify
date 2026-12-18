import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/utils/Axios";
import type { Product } from "@/types/type";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { LoadingPage } from "@/components/LoadingPage";
import { toast } from "sonner";
import { Package, Power, Search } from "lucide-react";

type AdminProduct = Product & { storeName?: string | null };

export const AdminProducts = () => {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/admin/products", { withCredentials: true });
      setProducts(res.data?.data ?? []);
    } catch {
      toast.error("Failed to fetch products");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleToggle = async (id: string) => {
    try {
      setTogglingId(id);
      const res = await api.patch(
        `/admin/products/${id}/toggle`,
        {},
        { withCredentials: true },
      );
      const updated = res.data?.data;
      setProducts((prev) =>
        prev.map((p) =>
          p.id === id ? { ...p, isActive: updated?.isActive ?? !p.isActive } : p,
        ),
      );
      toast.success(res.data?.message || "Product updated");
    } catch {
      toast.error("Failed to toggle product");
    } finally {
      setTogglingId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.storeName || "").toLowerCase().includes(q),
    );
  }, [products, query]);

  if (loading) return <LoadingPage />;

  return (
    <div className="space-y-6 p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-primary text-3xl font-bold tracking-tight">
            Product Moderation
          </h1>
          <p className="text-muted-foreground mt-1">
            Review all marketplace products ({products.length}) and toggle
            visibility.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="text-muted-foreground absolute top-2.5 left-3 h-4 w-4" />
          <Input
            placeholder="Search product or store..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      <div className="space-y-3">
        {filtered.slice(0, 100).map((p) => (
          <Card key={p.id} className="rounded-2xl">
            <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <div className="bg-muted h-14 w-14 shrink-0 overflow-hidden rounded-xl border">
                  {p.image?.[0] ? (
                    <img
                      src={p.image[0]}
                      alt={p.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Package className="text-muted-foreground h-5 w-5" />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold">{p.name}</p>
                    <Badge variant={p.isActive ? "default" : "secondary"}>
                      {p.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground text-xs">
                    Store: {p.storeName || "Kartify Seller"} • ₹
                    {Number(p.price).toLocaleString("en-IN")} • Stock: {p.stock}
                  </p>
                </div>
              </div>

              <Button
                variant={p.isActive ? "outline" : "default"}
                size="sm"
                disabled={togglingId === p.id}
                onClick={() => handleToggle(p.id)}
              >
                <Power className="mr-1.5 h-3.5 w-3.5" />
                {p.isActive ? "Deactivate" : "Activate"}
              </Button>
            </CardContent>
          </Card>
        ))}

        {filtered.length === 0 && (
          <Card className="rounded-2xl border-dashed p-12 text-center">
            <p className="text-muted-foreground">No products match your search.</p>
          </Card>
        )}
      </div>
    </div>
  );
};

export default AdminProducts;
