"use client";

import { useState, useEffect } from "react";
import { Star, Loader2, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { upsertBookReview, type BookReview } from "@/lib/lms";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";

interface BookReviewsSectionProps {
  bookId: string;
  reviews: BookReview[];
  onReviewsChange: (next: BookReview[]) => void;
}

export function BookReviewsSection({
  bookId,
  reviews,
  onReviewsChange,
}: BookReviewsSectionProps) {
  const { user, profile } = useAuth();
  const { t } = useLanguage();
  const existingUserReview = user
    ? reviews.find((r) => r.user_id === user.id)
    : undefined;

  const [rating, setRating] = useState<number>(existingUserReview?.rating || 5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState<string>(existingUserReview?.comment || "");
  const [submitting, setSubmitting] = useState(false);

  // Sync form state once async reviews finish loading or when switching books
  useEffect(() => {
    if (existingUserReview) {
      setRating(existingUserReview.rating || 5);
      setComment(existingUserReview.comment || "");
    } else {
      setRating(5);
      setComment("");
    }
  }, [existingUserReview, bookId]);

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("Please sign in to submit a review.");
      return;
    }
    if (!comment.trim()) {
      toast.error("Please write a short review comment.");
      return;
    }

    setSubmitting(true);
    try {
      const reviewerName =
        profile?.full_name || profile?.name || user.email?.split("@")[0] || "Library Member";
      const saved = await upsertBookReview({
        userId: user.id,
        bookId,
        reviewerName,
        rating,
        comment,
      });
      const updated = [saved, ...reviews.filter((r) => r.user_id !== user.id)];
      onReviewsChange(updated);
      toast.success(existingUserReview ? "Review updated." : "Thank you for your review!");
    } catch {
      toast.error("Could not save your review. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="reviews" className="space-y-4 pt-6 border-t border-border/70 scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="text-base sm:text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-primary" />
            {t("book.reviewsTitle")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {reviews.length === 0
              ? t("book.noReviews")
              : `${avgRating} (${reviews.length} ${t("book.reviews")})`}
          </p>
        </div>

        {avgRating && (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-border/70 bg-card px-3 py-1.5 text-xs font-semibold tabular-nums">
            <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
            <span>{avgRating}</span>
            <span className="text-muted-foreground font-normal">/ 5</span>
          </div>
        )}
      </div>

      {/* Review Composer */}
      {user && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5 space-y-3.5 shadow-2xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              {existingUserReview ? "Update your rating" : "Rate this book"}
            </span>
            <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
              {[1, 2, 3, 4, 5].map((star) => {
                const active = star <= (hoverRating || rating);
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-muted transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                    aria-label={`${star} star${star > 1 ? "s" : ""}`}
                  >
                    <Star
                      className={`h-5 w-5 transition-colors ${
                        active ? "fill-amber-500 text-amber-500" : "text-muted-foreground/40"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={t("book.reviewPlaceholder")}
            rows={3}
            className="text-xs sm:text-sm rounded-xl resize-none"
          />

          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={submitting}
              size="sm"
              className="rounded-xl px-4 font-semibold"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
              {existingUserReview ? t("book.updateReview") : t("book.submitReview")}
            </Button>
          </div>
        </form>
      )}

      {/* Reviews List */}
      {reviews.length > 0 && (
        <div className="space-y-2.5">
          {reviews.map((rev) => (
            <div
              key={rev.id}
              className="rounded-xl border border-border/70 bg-card/80 p-4 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    {rev.reviewer_name}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-3 w-3 ${
                          s <= rev.rating
                            ? "fill-amber-500 text-amber-500"
                            : "text-muted-foreground/30"
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {new Date(rev.created_at).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-foreground/85 leading-relaxed">
                {rev.comment}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
