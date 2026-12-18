import type { Product } from "@/types/type";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ShoppingCart, Sparkles, SlidersHorizontal, X, Scale } from "lucide-react";
import {
  COMPARE_EVENT,
  clearCompareList,
  getCompareList,
} from "@/lib/compareStore";
import { getRecentlyViewed } from "@/lib/recentlyViewed";
import ProductCard from "@/components/ProductCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useGetUserQuery } from "@/redux/user/userApi";
import { useAddToCartMutation } from "@/redux/cart/cartApi";
import {
  useAddItemToWishlistMutation,
  useFetchWishlistQuery,
  useRemoveItemFromWishlistMutation,
} from "@/redux/wishlist/wishlistApi";
import { api } from "@/utils/Axios";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

export const Products = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [recommendations, setRecommendations] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const limit = 20;

  const { data: user } = useGetUserQuery();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get("search") || "";
  const selectedCategory = searchParams.get("category") || "all";
  const selectedSort = searchParams.get("sort") || "newest";
  const minPrice = searchParams.get("minPrice") || "";
  const maxPrice = searchParams.get("maxPrice") || "";
  const inStockOnly = searchParams.get("inStock") === "true";

  const [priceMinInput, setPriceMinInput] = useState(minPrice);
  const [priceMaxInput, setPriceMaxInput] = useState(maxPrice);
  const [compareItems, setCompareItems] = useState<Product[]>(() =>
    getCompareList(),
  );
  const [recentlyViewed] = useState<Product[]>(() => getRecentlyViewed());

  useEffect(() => {
    const sync = () => setCompareItems(getCompareList());
    window.addEventListener(COMPARE_EVENT, sync);
    return () => window.removeEventListener(COMPARE_EVENT, sync);
  }, []);

  const updateFilterParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === "all" || value === "false") {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setCurrentPage(1);
    setSearchParams(next);
  };

  const clearAllFilters = () => {
    setPriceMinInput("");
    setPriceMaxInput("");
    setCurrentPage(1);
    setSearchParams({});
  };

  const hasActiveFilters =
    Boolean(query) ||
    selectedCategory !== "all" ||
    selectedSort !== "newest" ||
    Boolean(minPrice) ||
    Boolean(maxPrice) ||
    inStockOnly;

  const [addToCart] = useAddToCartMutation();
  const [removeItemFromWishlist] = useRemoveItemFromWishlistMutation();
  const [addItemToWishlist] = useAddItemToWishlistMutation();
  const { data: wishlistData } = useFetchWishlistQuery(undefined, {
    skip: !user,
  });
  const wishlistIds = useMemo(
    () => new Set(wishlistData?.map((item) => item.wishlist.productId) ?? []),
    [wishlistData],
  );

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const res = await api.get("/products/categories");
        setCategories(res.data?.data ?? []);
      } catch {
        // optional
      }
    };
    fetchCategories();
  }, []);

  const fetchProducts = useCallback(
    async (page: number) => {
      try {
        setPageLoading(true);
        const params = new URLSearchParams({
          page: String(page),
          limit: String(limit),
          sort: selectedSort,
        });
        if (query) params.set("search", query);
        if (selectedCategory !== "all") params.set("category", selectedCategory);
        if (minPrice) params.set("minPrice", minPrice);
        if (maxPrice) params.set("maxPrice", maxPrice);
        if (inStockOnly) params.set("inStock", "true");

        const response = await api.get(`/products?${params.toString()}`);
        const data = response?.data?.data ?? response?.data;
        if (data?.products) {
          setProducts(data.products);
          setTotalPages(Math.max(data.totalPages || 1, 1));
        } else if (Array.isArray(data)) {
          setProducts(data);
        }
      } catch {
        toast.error("Failed to load products");
      } finally {
        setPageLoading(false);
      }
    },
    [query, selectedCategory, selectedSort, minPrice, maxPrice, inStockOnly],
  );

  useEffect(() => {
    fetchProducts(currentPage);
  }, [currentPage, fetchProducts]);

  const fetchRecommendations = useCallback(async () => {
    try {
      const response = await api.get(`/recommendation`, {
        withCredentials: true,
      });
      const data = response?.data?.data ?? response?.data;
      if (Array.isArray(data)) {
        setRecommendations(data);
      }
    } catch (error) {
      console.error("Recommendation error", error);
    }
  }, []);

  useEffect(() => {
    if (user) {
      fetchRecommendations();
    }
  }, [user, fetchRecommendations]);

  const handleAddToCart = useCallback(
    async (e: React.MouseEvent, productId: string) => {
      e.stopPropagation();
      try {
        setActionLoading(productId);
        await addToCart(productId);
        toast.success("Item added to cart");
      } catch (error) {
        toast.error("Failed to add item");
      } finally {
        setActionLoading(null);
      }
    },
    [addToCart],
  );

  const handleWishlistToggle = useCallback(
    async (e: React.MouseEvent, productId: string) => {
      e.stopPropagation();
      try {
        if (wishlistIds.has(productId)) {
          await removeItemFromWishlist(productId);
          toast.success("Removed from Wishlist");
        } else {
          await addItemToWishlist(productId);
          toast.success("Item added to wishlist");
        }
      } catch (error) {
        toast.error("Wishlist error");
      }
    },
    [wishlistIds, removeItemFromWishlist, addItemToWishlist],
  );

  return (
    <div className="bg-muted/20 min-h-screen pb-20">
      {/* Page Header */}
      <div className="bg-background border-border/50 mb-10 border-b px-6 py-12 text-center">
        <h1 className="text-foreground mb-4 flex items-center justify-center gap-2 text-4xl font-bold tracking-tight">
          Explore Products <Sparkles className="text-primary h-6 w-6" />
        </h1>
        <p className="text-muted-foreground mx-auto max-w-2xl text-lg">
          Discover our curated collection of premium products, designed to
          elevate your everyday lifestyle.
        </p>
      </div>
      <div className="mx-auto max-w-7xl px-6">
        {/* Filter & Sort Toolbar */}
        <div className="bg-background border-border/60 mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <div className="text-muted-foreground flex items-center gap-1.5 text-sm font-medium">
              <SlidersHorizontal className="h-4 w-4" />
              Filters:
            </div>

            <Select
              value={selectedCategory}
              onValueChange={(val) => updateFilterParam("category", val)}
            >
              <SelectTrigger className="w-44 rounded-xl">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1.5">
              <Input
                type="number"
                placeholder="Min ₹"
                value={priceMinInput}
                onChange={(e) => setPriceMinInput(e.target.value)}
                onBlur={() =>
                  updateFilterParam("minPrice", priceMinInput || null)
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    updateFilterParam("minPrice", priceMinInput || null);
                  }
                }}
                className="w-24 rounded-xl"
              />
              <span className="text-muted-foreground text-xs">-</span>
              <Input
                type="number"
                placeholder="Max ₹"
                value={priceMaxInput}
                onChange={(e) => setPriceMaxInput(e.target.value)}
                onBlur={() =>
                  updateFilterParam("maxPrice", priceMaxInput || null)
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    updateFilterParam("maxPrice", priceMaxInput || null);
                  }
                }}
                className="w-24 rounded-xl"
              />
            </div>

            <Button
              type="button"
              variant={inStockOnly ? "default" : "outline"}
              size="sm"
              className="rounded-xl"
              onClick={() =>
                updateFilterParam("inStock", inStockOnly ? null : "true")
              }
            >
              In Stock Only
            </Button>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-muted-foreground hover:text-foreground rounded-xl"
                onClick={clearAllFilters}
              >
                <X className="mr-1 h-3.5 w-3.5" /> Clear
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-muted-foreground text-sm">Sort:</span>
            <Select
              value={selectedSort}
              onValueChange={(val) => updateFilterParam("sort", val)}
            >
              <SelectTrigger className="w-44 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest First</SelectItem>
                <SelectItem value="price_asc">Price: Low to High</SelectItem>
                <SelectItem value="price_desc">Price: High to Low</SelectItem>
                <SelectItem value="name_asc">Name: A to Z</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {!hasActiveFilters && recentlyViewed.length > 0 && (
          <div className="mb-12">
            <h2 className="text-foreground mb-5 text-xl font-bold">
              Recently Viewed
            </h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-6">
              {recentlyViewed.map((item) => (
                <button
                  key={`recent-${item.id}`}
                  type="button"
                  onClick={() => navigate(`/products/${item.id}`)}
                  className="bg-background hover:border-primary/40 flex flex-col overflow-hidden rounded-2xl border p-2.5 text-left transition-all hover:shadow-md"
                >
                  <div className="bg-muted/40 mb-2 aspect-square w-full overflow-hidden rounded-xl">
                    {item.image?.[0] ? (
                      <img
                        src={item.image[0]}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                  </div>
                  <p className="line-clamp-1 text-xs font-semibold">
                    {item.name}
                  </p>
                  <p className="text-primary mt-0.5 text-xs font-bold">
                    ₹{Number(item.price).toLocaleString("en-IN")}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {!hasActiveFilters && recommendations.length > 0 && (
          <div className="mb-12">
            <h2 className="text-foreground mb-5 flex items-center gap-2 text-2xl font-bold">
              <Sparkles className="text-primary h-6 w-6" /> Recommended for You
            </h2>
            <div className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-3">
              {recommendations.map((item) => (
                <div
                  key={`reco-${item.id}`}
                  className="w-[260px] shrink-0 snap-start sm:w-[270px]"
                >
                  <ProductCard
                    item={item}
                    wishlistIds={wishlistIds}
                    actionLoading={actionLoading}
                    onWishlistToggle={handleWishlistToggle}
                    onAddToCart={handleAddToCart}
                    navigate={navigate}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {recommendations.length > 0 && (
          <h2 className="text-foreground mb-6 text-2xl font-bold">
            All Products
          </h2>
        )}

        {pageLoading ? (
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div key={n} className="flex flex-col gap-4">
                <div className="bg-muted/50 h-64 w-full animate-pulse rounded-2xl"></div>
                <div className="space-y-2">
                  <div className="bg-muted/50 h-4 w-3/4 animate-pulse rounded"></div>
                  <div className="bg-muted/50 h-4 w-1/2 animate-pulse rounded"></div>
                </div>
                <div className="bg-muted/50 mt-4 h-10 w-full animate-pulse rounded-full"></div>
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="bg-background border-border flex flex-col items-center justify-center rounded-3xl border border-dashed py-32 text-center">
            <ShoppingCart className="text-muted-foreground mb-4 h-16 w-16 opacity-50" />
            <h2 className="mb-2 text-2xl font-semibold">No products found</h2>
            <p className="text-muted-foreground">
              Check back later for new arrivals.
            </p>
          </div>
        ) : (
          <>
            <div className="mb-10 grid grid-cols-1 gap-8 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {products.map((item) => (
                <ProductCard
                  key={item.id}
                  item={item}
                  wishlistIds={wishlistIds}
                  actionLoading={actionLoading}
                  onWishlistToggle={handleWishlistToggle}
                  onAddToCart={handleAddToCart}
                  navigate={navigate}
                />
              ))}
            </div>
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    onClick={() =>
                      setCurrentPage((prev) => Math.max(prev - 1, 1))
                    }
                    className={
                      currentPage === 1
                        ? "pointer-events-none opacity-50"
                        : "cursor-pointer"
                    }
                  />
                </PaginationItem>

                <PaginationItem>
                  <PaginationLink
                    onClick={() => setCurrentPage(1)}
                    isActive={currentPage === 1}
                    className="cursor-pointer"
                  >
                    1
                  </PaginationLink>
                </PaginationItem>

                {currentPage > 3 && (
                  <PaginationItem>
                    <PaginationEllipsis />
                  </PaginationItem>
                )}

                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((page) => page !== 1 && page !== totalPages)
                  .filter((page) => Math.abs(page - currentPage) <= 1)
                  .map((page) => (
                    <PaginationItem key={page}>
                      <PaginationLink
                        onClick={() => setCurrentPage(page)}
                        isActive={currentPage === page}
                        className="cursor-pointer"
                      >
                        {page}
                      </PaginationLink>
                    </PaginationItem>
                  ))}

                {currentPage < totalPages - 2 && (
                  <PaginationItem>
                    <PaginationEllipsis />
                  </PaginationItem>
                )}

                {totalPages > 1 && (
                  <PaginationItem>
                    <PaginationLink
                      onClick={() => setCurrentPage(totalPages)}
                      isActive={currentPage === totalPages}
                      className="cursor-pointer"
                    >
                      {totalPages}
                    </PaginationLink>
                  </PaginationItem>
                )}

                <PaginationItem>
                  <PaginationNext
                    onClick={() =>
                      setCurrentPage((prev) => Math.min(prev + 1, totalPages))
                    }
                    className={
                      currentPage === totalPages
                        ? "pointer-events-none opacity-50"
                        : "cursor-pointer"
                    }
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </>
        )}
      </div>

      {/* Floating Compare Bar */}
      {compareItems.length > 0 && (
        <div className="bg-background/95 border-border fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-4 rounded-2xl border px-5 py-3 shadow-2xl backdrop-blur-md">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Scale className="text-primary h-4 w-4" />
            <span>{compareItems.length} / 3 selected</span>
          </div>
          <Button
            size="sm"
            onClick={() => navigate("/compare")}
            disabled={compareItems.length < 2}
            className="rounded-xl"
          >
            Compare Now
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={clearCompareList}
            className="rounded-xl"
          >
            Clear
          </Button>
        </div>
      )}
    </div>
  );
};
export default Products;
