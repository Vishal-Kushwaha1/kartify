import { reviewSchema, type ReviewProps } from "@/types/schema";
import { zodResolver } from "@hookform/resolvers/zod";
import { Star } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { api } from "@/utils/Axios";
import { useParams } from "react-router-dom";
import { useGetUserQuery } from "@/redux/user/userApi";

export const ReviewForm = ({
  onReviewAdded,
}: {
  onReviewAdded?: () => void;
}) => {
  const [rating, setRating] = useState(0);

  const { data: user } = useGetUserQuery();

  const { id } = useParams();

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ReviewProps>({
    resolver: zodResolver(reviewSchema),
    defaultValues: {
      rating: 0,
      comment: "",
    },
  });

  const onSubmit = async (data: ReviewProps) => {
    try {
      await api.post(
        `/review/${id}`,
        { ...data, rating },
        { withCredentials: true },
      );
      reset();
      setRating(0);
      onReviewAdded?.();

      toast.success("Thanks for sharing your experience");
    } catch (error) {
      toast.error("Please try again");
    }
  };

  return (
    <div className="bg-background rounded-xl border p-6">
      <div className="mb-6">
        <h2 className="text-foreground text-xl font-medium tracking-tight">
          Share your experience
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Tell others what you think about this product.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <input type="hidden" {...register("rating", { valueAsNumber: true })} />

        <div className="space-y-2">
          <p className="text-muted-foreground text-xs">Give rating</p>

          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                className="hover:bg-muted rounded-md p-1 transition"
                onClick={() => {
                  setRating(value);
                  setValue("rating", value, { shouldValidate: true });
                }}
              >
                <Star
                  className={`size-5 ${
                    value <= rating
                      ? "fill-primary text-primary"
                      : "text-muted-foreground"
                  }`}
                />
              </button>
            ))}
          </div>

          {errors.rating && (
            <p className="text-primary text-xs">{errors.rating.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-muted-foreground text-xs">Comment</p>

          <Textarea
            placeholder="Write your review..."
            className="min-h-28 resize-none"
            {...register("comment")}
          />

          {errors.comment && (
            <p className="text-primary text-xs">{errors.comment.message}</p>
          )}
        </div>

        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={!user || isSubmitting}
            className="bg-primary hover:bg-primary/90 text-white"
          >
            {isSubmitting ? "Submitting..." : "Submit Review"}
          </Button>
        </div>
      </form>
    </div>
  );
};
