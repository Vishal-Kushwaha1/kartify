import type { Product, Review as ReviewProps, User } from "@/types/type";
import { api } from "@/utils/Axios";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
} from "@/components/ui/carousel";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Hash,
  Package,
  Scale,
  Sparkles,
  Star,
  Store,
  XCircle,
} from "lucide-react";
import { toggleCompareProduct } from "@/lib/compareStore";
import { optimizeImageUrl } from "@/lib/utils";
import { ReviewForm } from "@/components/ReviewForm";
import { Review } from "@/components/Review";
import { toast } from "sonner";
import { addRecentlyViewed } from "@/lib/recentlyViewed";
import {
  useAddItemToWishlistMutation,
  useFetchWishlistQuery,
  useRemoveItemFromWishlistMutation,
} from "@/redux/wishlist/wishlistApi";
import { useGetUserQuery } from "@/redux/user/userApi";
import {
  useAddToCartMutation,
  useGetCartItemQuery,
} from "@/redux/cart/cartApi";

type ReviewPropsData = { review: ReviewProps; user: User };

export const ProductDetailPage = () => {
  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<ReviewPropsData[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [reviewLoading, setReviewLoading] = useState<boolean>(true);
  const [reviewSummary, setReviewSummary] = useState<{
    verdict: string;
    pros: string[];
    cons: string[];
  } | null>(null);
  const [cartLoading, setCartLoading] = useState<boolean>(false);
  const navigate = useNavigate();

  const { data: user } = useGetUserQuery();
  const { data: cart } = useGetCartItemQuery();
  const [addToCart] = useAddToCartMutation();
  const { id } = useParams();

  const { data: wishlistData } = useFetchWishlistQuery(undefined, {
    skip: !user,
  });
  const [addItemToWishlist] = useAddItemToWishlistMutation();
  const [removeItemFromWishlist] = useRemoveItemFromWishlistMutation();

  const isInCart = cart?.some(
    (item) => item.cart_item.productId === product?.id,
  );
  const isInWishlist = useMemo(
    () =>
      Boolean(
        product?.id &&
          wishlistData?.some((w) => w.wishlist.productId === product.id),
      ),
    [wishlistData, product?.id],
  );

  const handleWishlistToggle = async () => {
    if (!product?.id) return;
    try {
      if (isInWishlist) {
        await removeItemFromWishlist(product.id).unwrap();
        toast.success("Removed from wishlist");
      } else {
        await addItemToWishlist(product.id).unwrap();
        toast.success("Item added to wishlist");
      }
    } catch {
      toast.error("Wishlist error");
    }
  };

  const handleButtonCLick = async () => {
    if (isInCart) {
      navigate("/checkout");
    } else if (product?.id) {
      try {
        setCartLoading(true);
        await addToCart(product.id).unwrap();
        toast.success("Item added to cart");
      } catch {
        toast.error("Failed to add item");
      } finally {
        setCartLoading(false);
      }
    }
  };

  const fetchReviews = useCallback(async () => {
    try {
      setReviewLoading(true);
      const result = await api.get(`/review/${id}`);
      const list = result.data.data || [];
      setReviews(list);
      if (list.length >= 2) {
        api
          .get(`/ai/review-summary/${id}`)
          .then((res) => {
            if (res.data?.data) setReviewSummary(res.data.data);
          })
          .catch(() => {});
      }
    } catch {
      console.error("unable to load reviews");
    } finally {
      setReviewLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const fetchProduct = async () => {
      try {
        setLoading(true);
        const result = await api.get(`/products/${id}`);
        setProduct(result.data.data);
        if (result.data.data) {
          addRecentlyViewed(result.data.data);
        }
        if (user) {
          await api.post(
            `/recommendation/track`,
            { productId: id, actionType: "view" },
            { withCredentials: true },
          );
        }
      } catch {
        toast.error("Unable to load product. Please refresh");
      } finally {
        setLoading(false);
      }
    };

    fetchProduct();
    fetchReviews();
  }, [user, id, fetchReviews]);

  const images = product?.image ?? [];
  const categories = product?.category ?? [];
  const stock = product?.stock ?? 0;
  const stockStatus =
    stock > 10 ? "In Stock" : stock > 0 ? "Low Stock" : "Out of Stock";
  const stockDotClass =
    stock > 10
      ? "bg-primary"
      : stock > 0
        ? "bg-primary"
        : "bg-muted-foreground";

  if (loading) {
    return (
      <div className="bg-muted/40 text-foreground min-h-screen px-6 py-10">
        <div className="mx-auto max-w-6xl space-y-6">
          <div className="flex items-center justify-between">
            <Skeleton className="h-9 w-32" />
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <Card className="bg-background rounded-xl border p-6 shadow-none">
              <Skeleton className="aspect-square w-full rounded-xl" />
            </Card>

            <Card className="bg-background rounded-xl border p-6 shadow-none">
              <div className="space-y-5">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-8 w-3/4" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="bg-muted/40 text-foreground flex min-h-screen items-center justify-center px-6 py-10">
        <Card className="bg-background w-full max-w-md rounded-xl border p-6 text-center shadow-none">
          <div className="bg-muted/40 mx-auto mb-4 flex size-12 items-center justify-center rounded-full border">
            <Package className="text-muted-foreground size-5" />
          </div>
          <h2 className="text-xl font-medium tracking-tight">
            Product does not exist
          </h2>
          <p className="text-muted-foreground mt-2 text-sm">
            The product you are looking for may have been removed.
          </p>
          <Button
            className="bg-primary hover:bg-primary/90 mt-6 text-white"
            onClick={() => navigate(-1)}
          >
            <ArrowLeft className="mr-2 size-4" />
            Go Back
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="bg-muted/40 text-foreground min-h-screen px-6 py-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <Button
            variant="outline"
            className="w-fit"
            onClick={() => navigate(-1)}
          >
            <ArrowLeft className="mr-2 size-4" />
            Back
          </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <Card className="bg-background rounded-xl border p-6 shadow-none">
            {images?.length > 0 ? (
              <Carousel
                className="w-full"
                opts={{ align: "start", loop: true }}
              >
                <CarouselContent>
                  {images.map((img, index) => (
                    <CarouselItem key={index}>
                      <Card className="bg-background overflow-hidden rounded-xl border shadow-none">
                        <CardContent className="flex aspect-square items-center justify-center p-6">
                          <img
                            src={optimizeImageUrl(img, 900)}
                            alt={product.name}
                            className="h-full w-full rounded-lg object-contain"
                          />
                        </CardContent>
                      </Card>
                    </CarouselItem>
                  ))}
                </CarouselContent>

                {images.length > 1 && (
                  <>
                    <CarouselPrevious className="left-3" />
                    <CarouselNext className="right-3" />
                  </>
                )}
              </Carousel>
            ) : (
              <div className="bg-muted/40 flex aspect-square items-center justify-center rounded-xl border">
                <div className="text-center">
                  <Package className="text-muted-foreground mx-auto size-8" />
                  <p className="text-muted-foreground mt-3 text-sm">
                    No image found
                  </p>
                </div>
              </div>
            )}
          </Card>

          <Card className="bg-background rounded-xl border p-6 shadow-none">
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-muted-foreground text-xs">Product ID</p>
                  <div className="mt-1 flex items-center gap-2">
                    <Hash className="text-muted-foreground size-4" />
                    <span className="text-sm">{product.id.slice(-8)}</span>
                  </div>
                </div>

                <Badge
                  variant="outline"
                  className="border-primary/30 text-primary"
                >
                  {product.isActive ? (
                    <CheckCircle2 className="mr-1 size-3" />
                  ) : (
                    <XCircle className="mr-1 size-3" />
                  )}
                  {product.isActive ? "Active" : "Inactive"}
                </Badge>
              </div>

              <div>
                <h1 className="text-2xl font-medium tracking-tight">
                  {product.name || "Product Name"}
                </h1>
                <div className="mt-3 flex flex-wrap items-baseline gap-3">
                  <span className="text-primary text-3xl font-extrabold tracking-tight">
                    ₹{Number(product.price).toLocaleString("en-IN")}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {Number(product.price) > 400
                      ? "Free Delivery • Inclusive of taxes"
                      : "+ ₹60 delivery (Free above ₹400)"}
                  </span>
                </div>
                <p className="text-muted-foreground mt-3 text-sm leading-6">
                  {product.description || "No description available."}
                </p>
              </div>

              {categories?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-muted-foreground text-xs">Categories</p>
                  <div className="flex flex-wrap gap-2">
                    {categories?.map((cat, index) => (
                      <Badge key={index} variant="secondary">
                        #{cat}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="bg-background rounded-xl border p-4">
                  <p className="text-muted-foreground text-xs">Seller</p>
                  <div className="mt-3 flex items-center gap-3">
                    <Avatar className="size-9">
                      <AvatarFallback>
                        <Store className="size-4" />
                      </AvatarFallback>
                    </Avatar>
                    <p className="truncate text-sm font-medium">
                      {product.sellerStore || "Kartify Seller"}
                    </p>
                  </div>
                </div>

                <div className="bg-background rounded-xl border p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-muted-foreground text-xs">
                        Stock Status
                      </p>

                      <div className="mt-3 flex items-center gap-2">
                        <span
                          className={`size-2.5 rounded-full ${stockDotClass}`}
                        />
                        <p className="text-foreground text-sm font-medium">
                          {stockStatus}
                        </p>
                      </div>
                    </div>

                    <Badge
                      variant="outline"
                      className="border-primary/30 text-primary"
                    >
                      {stock} left
                    </Badge>
                  </div>

                  <p className="text-muted-foreground mt-3 text-xs">
                    {stock > 0
                      ? "Inventory is available for this product."
                      : "This product is currently unavailable."}
                  </p>
                </div>
              </div>

              <div className="grid gap-3 border-t pt-6 sm:grid-cols-2">
                <div>
                  <p className="text-muted-foreground text-xs">Created At</p>
                  <div className="mt-1 flex items-center gap-2 text-sm">
                    <Calendar className="text-muted-foreground size-4" />
                    {new Date(product.createdAt).toLocaleDateString()}
                  </div>
                </div>

                <div>
                  <p className="text-muted-foreground text-xs">Updated At</p>
                  <div className="mt-1 flex items-center gap-2 text-sm">
                    <Calendar className="text-muted-foreground size-4" />
                    {new Date(product.updatedAt).toLocaleDateString()}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 border-t pt-6">
                <Button
                  variant="outline"
                  onClick={() => {
                    const res = toggleCompareProduct(product);
                    if (res.limitReached) {
                      toast.warning("You can compare up to 3 products");
                    } else {
                      toast.success(
                        res.added
                          ? "Added to compare"
                          : "Removed from compare",
                      );
                    }
                  }}
                >
                  <Scale className="mr-2 h-4 w-4" /> Compare
                </Button>
                {user && (
                  <>
                    <Button
                      variant={isInWishlist ? "secondary" : "outline"}
                      onClick={handleWishlistToggle}
                      className="flex-1"
                    >
                      {isInWishlist ? "In Wishlist" : "Add to Wishlist"}
                    </Button>
                    <Button
                      onClick={handleButtonCLick}
                      disabled={cartLoading || (!isInCart && stock <= 0)}
                      className="flex-1"
                    >
                      {isInCart
                        ? "Checkout"
                        : stock <= 0
                          ? "Out of Stock"
                          : "Add to Cart"}
                    </Button>
                  </>
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* Reviews Section */}
        <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          {/* Review Form */}
          <div>
            <ReviewForm onReviewAdded={fetchReviews} />
          </div>

          {/* Reviews List */}
          <div className="space-y-3">
            <div className="space-y-2">
              <h3 className="text-lg font-medium tracking-tight">
                Customer Reviews
              </h3>
              {reviews.length > 0 && !reviewLoading && (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`h-4 w-4 ${
                          star <=
                          Math.round(
                            reviews.reduce(
                              (sum: number, r: ReviewPropsData) =>
                                sum + r.review.rating,
                              0,
                            ) / reviews.length,
                          )
                            ? "fill-primary text-primary"
                            : "text-muted-foreground"
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-foreground text-sm font-medium">
                    {(
                      reviews.reduce(
                        (sum: number, r: ReviewPropsData) =>
                          sum + r.review.rating,
                        0,
                      ) / reviews.length
                    ).toFixed(1)}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    ({reviews.length} review{reviews.length !== 1 ? "s" : ""})
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-3">
              {reviewSummary && (
                <div className="bg-primary/5 border-primary/20 space-y-2 rounded-xl border p-4">
                  <p className="text-primary flex items-center gap-1.5 text-xs font-semibold uppercase">
                    <Sparkles className="h-3.5 w-3.5" /> AI Review Insights
                  </p>
                  <p className="text-foreground text-sm font-medium">
                    {reviewSummary.verdict}
                  </p>
                  <div className="grid gap-2 pt-1 text-xs sm:grid-cols-2">
                    {reviewSummary.pros?.length > 0 && (
                      <div>
                        <p className="font-semibold text-emerald-600">Pros</p>
                        <ul className="text-muted-foreground list-disc pl-4">
                          {reviewSummary.pros.map((pro, i) => (
                            <li key={i}>{pro}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {reviewSummary.cons?.length > 0 && (
                      <div>
                        <p className="font-semibold text-rose-600">Cons</p>
                        <ul className="text-muted-foreground list-disc pl-4">
                          {reviewSummary.cons.map((con, i) => (
                            <li key={i}>{con}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {reviewLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 2 }).map((_, i) => (
                    <div
                      key={i}
                      className="bg-background space-y-3 rounded-xl border p-4"
                    >
                      <div className="flex items-center gap-3">
                        <Skeleton className="h-9 w-9 rounded-full" />
                        <Skeleton className="h-4 w-32" />
                      </div>
                      <Skeleton className="h-16 w-full" />
                    </div>
                  ))}
                </div>
              ) : reviews.length === 0 ? (
                <div className="bg-muted/40 flex items-center justify-center rounded-xl border border-dashed py-8">
                  <p className="text-muted-foreground text-sm">
                    No reviews yet. Be the first to review!
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {reviews.map((feedback: ReviewPropsData) => (
                    <Review key={feedback.review.id} feedback={feedback} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductDetailPage;
