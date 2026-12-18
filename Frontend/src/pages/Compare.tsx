import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Product } from "@/types/type";
import {
  COMPARE_EVENT,
  clearCompareList,
  getCompareList,
  removeCompareProduct,
} from "@/lib/compareStore";
import { useAddToCartMutation } from "@/redux/cart/cartApi";
import { useGetUserQuery } from "@/redux/user/userApi";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  ArrowLeft,
  Package,
  Scale,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";

export const Compare = () => {
  const [items, setItems] = useState<Product[]>(() => getCompareList());
  const navigate = useNavigate();
  const { data: user } = useGetUserQuery();
  const [addToCart] = useAddToCartMutation();

  useEffect(() => {
    const sync = () => setItems(getCompareList());
    window.addEventListener(COMPARE_EVENT, sync);
    return () => window.removeEventListener(COMPARE_EVENT, sync);
  }, []);

  const lowestPrice =
    items.length > 0 ? Math.min(...items.map((p) => Number(p.price))) : 0;

  const handleAddToCart = async (productId: string) => {
    if (!user) {
      navigate("/login");
      return;
    }
    try {
      await addToCart(productId).unwrap();
      toast.success("Item added to cart");
    } catch {
      toast.error("Failed to add to cart");
    }
  };

  if (items.length === 0) {
    return (
      <div className="bg-muted/20 flex min-h-[70vh] items-center justify-center px-6 py-16">
        <Card className="max-w-md rounded-3xl p-10 text-center">
          <Scale className="text-muted-foreground mx-auto mb-4 h-12 w-12 opacity-50" />
          <h2 className="text-2xl font-bold">No Products to Compare</h2>
          <p className="text-muted-foreground mt-2 mb-6 text-sm">
            Select 2 to 3 products from the catalog using the Compare icon to
            view a side-by-side comparison.
          </p>
          <Button onClick={() => navigate("/products")} className="rounded-xl">
            Browse Products
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="bg-muted/20 min-h-screen px-6 py-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="icon"
              onClick={() => navigate(-1)}
              className="rounded-full"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <Scale className="text-primary h-6 w-6" /> Compare Products
              </h1>
              <p className="text-muted-foreground text-sm">
                Comparing {items.length} product{items.length > 1 ? "s" : ""}
              </p>
            </div>
          </div>

          <Button
            variant="ghost"
            className="text-destructive hover:bg-destructive/10"
            onClick={() => {
              clearCompareList();
              setItems([]);
            }}
          >
            <Trash2 className="mr-2 h-4 w-4" /> Clear All
          </Button>
        </div>

        <Card className="bg-background overflow-x-auto rounded-2xl border">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-muted-foreground w-44 p-5 font-medium">
                  Product
                </th>
                {items.map((item) => (
                  <th key={item.id} className="w-64 p-5 align-top">
                    <div className="relative space-y-3">
                      <button
                        type="button"
                        onClick={() => setItems(removeCompareProduct(item.id))}
                        className="bg-muted hover:bg-destructive hover:text-destructive-foreground absolute top-0 right-0 rounded-full p-1 transition-colors"
                        title="Remove"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                      <div
                        onClick={() => navigate(`/products/${item.id}`)}
                        className="bg-muted/40 mx-auto flex h-36 w-36 cursor-pointer items-center justify-center overflow-hidden rounded-xl border"
                      >
                        {item.image?.[0] ? (
                          <img
                            src={item.image[0]}
                            alt={item.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Package className="text-muted-foreground h-8 w-8" />
                        )}
                      </div>
                      <p
                        onClick={() => navigate(`/products/${item.id}`)}
                        className="hover:text-primary cursor-pointer text-base font-semibold"
                      >
                        {item.name}
                      </p>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y">
              <tr>
                <td className="text-muted-foreground p-5 font-medium">Price</td>
                {items.map((item) => {
                  const isBest =
                    items.length > 1 && Number(item.price) === lowestPrice;
                  return (
                    <td key={item.id} className="p-5">
                      <div className="flex items-center gap-2">
                        <span className="text-lg font-bold">
                          ₹{Number(item.price).toLocaleString("en-IN")}
                        </span>
                        {isBest && (
                          <Badge className="bg-emerald-500 text-[10px] text-white">
                            Best Price
                          </Badge>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="text-muted-foreground p-5 font-medium">
                  Availability
                </td>
                {items.map((item) => (
                  <td key={item.id} className="p-5">
                    {item.stock > 0 ? (
                      <Badge
                        variant="outline"
                        className="border-emerald-200 bg-emerald-50 text-emerald-700"
                      >
                        In Stock ({item.stock} left)
                      </Badge>
                    ) : (
                      <Badge variant="destructive">Out of Stock</Badge>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="text-muted-foreground p-5 font-medium">
                  Categories
                </td>
                {items.map((item) => (
                  <td key={item.id} className="p-5">
                    <div className="flex flex-wrap gap-1">
                      {item.category?.length ? (
                        item.category.map((cat) => (
                          <Badge key={cat} variant="secondary">
                            {cat}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="text-muted-foreground p-5 font-medium">
                  Description
                </td>
                {items.map((item) => (
                  <td
                    key={item.id}
                    className="text-muted-foreground p-5 leading-relaxed"
                  >
                    {item.description || "No description available."}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="text-muted-foreground p-5 font-medium">
                  Action
                </td>
                {items.map((item) => (
                  <td key={item.id} className="p-5">
                    <Button
                      size="sm"
                      disabled={item.stock <= 0}
                      onClick={() => handleAddToCart(item.id)}
                      className="w-full rounded-xl"
                    >
                      <ShoppingCart className="mr-2 h-4 w-4" />
                      {item.stock > 0 ? "Add to Cart" : "Out of Stock"}
                    </Button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
};

export default Compare;
