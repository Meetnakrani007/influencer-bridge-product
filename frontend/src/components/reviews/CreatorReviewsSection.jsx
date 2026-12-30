import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { BadgeCheck, Loader2, Star } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ROLES } from "@/constants/enums";
import { reviewService } from "@/services/review.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function CreatorReviewsSection({ influencerId }) {
  const { isAuthenticated, user } = useAuth();
  const canReview = isAuthenticated && user?.role === ROLES.BUSINESS;

  const [reviewData, setReviewData] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState("");

  const fetchReviews = async (targetPage = page) => {
    setLoading(true);
    try {
      const data = await reviewService.getInfluencerReviews(influencerId, {
        page: targetPage,
        limit: 6,
      });
      setReviewData(data);
    } catch {
      // Quiet fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (influencerId) fetchReviews(page);
  }, [influencerId, page]);

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    setModalError("");
    const trimmedComment = comment.trim();
    if (!trimmedComment) {
      setModalError("Please write a brief description of your experience.");
      return;
    }
    setSubmitting(true);
    try {
      await reviewService.createReview({
        influencerId,
        rating,
        comment: trimmedComment,
      });
      toast.success("Review submitted!");
      setModalOpen(false);
      setComment("");
      setRating(5);
      setPage(1);
      await fetchReviews(1);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 403) {
        setModalError(
          "Approach or message this creator first before leaving a verified review."
        );
      } else if (status === 409) {
        setModalError("You have already reviewed this creator this month.");
      } else {
        setModalError(getApiErrorMessage(err, "Could not submit review."));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const total = reviewData?.totalReviews || 0;
  const avg = reviewData?.averageRating || 0;
  const dist = reviewData?.distribution || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const items = reviewData?.items || [];

  return (
    <section className="space-y-5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6 dark:border-white/[0.08] dark:bg-[#111528]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-base font-semibold text-foreground">
            Brand Reviews &amp; Ratings
          </h2>
          <p className="text-xs text-muted-foreground">
            Verified ratings from businesses who approached this creator.
          </p>
        </div>

        {canReview && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setModalError("");
              setModalOpen(true);
            }}
          >
            <Star className="h-3.5 w-3.5" />
            Write a Review
          </Button>
        )}
      </div>

      {/* Breakdown Bars */}
      <div className="grid grid-cols-1 gap-5 rounded-xl border border-slate-200/80 bg-slate-50 p-4 sm:grid-cols-12 dark:border-white/[0.07] dark:bg-[#0A0E1B]">
        <div className="flex flex-col items-center justify-center sm:col-span-4">
          <p className="font-heading text-4xl font-extrabold text-foreground tabular-nums">
            {total > 0 ? avg.toFixed(1) : "—"}
          </p>
          <div className="mt-1 flex items-center gap-0.5 text-amber-400">
            {[1, 2, 3, 4, 5].map((s) => (
              <Star
                key={s}
                className="h-3.5 w-3.5"
                fill={s <= Math.round(avg) ? "currentColor" : "none"}
              />
            ))}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {total} review{total === 1 ? "" : "s"}
          </p>
        </div>

        <div className="space-y-1.5 sm:col-span-8">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = dist[star] || 0;
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            return (
              <div key={star} className="flex items-center gap-2 text-xs">
                <span className="w-7 text-right font-medium text-muted-foreground tabular-nums">
                  {star}★
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-8 text-muted-foreground tabular-nums">
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Review List */}
      {loading && !reviewData ? (
        <p className="text-xs text-muted-foreground">Loading reviews...</p>
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
          No brand reviews yet.
        </p>
      ) : (
        <div className="space-y-3">
          {items.map((rev) => (
            <div
              key={rev._id}
              className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-white/[0.07] dark:bg-[#0A0E1B]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">
                    {rev.reviewerId?.name || "Verified Brand"}
                  </span>
                  {rev.isVerifiedInteraction && (
                    <Badge variant="success" className="h-5 px-2 text-[10px]">
                      <BadgeCheck className="h-3 w-3" />
                      Verified Interaction
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-0.5 text-amber-400">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className="h-3 w-3"
                      fill={s <= rev.rating ? "currentColor" : "none"}
                    />
                  ))}
                </div>
              </div>
              {rev.comment && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {rev.comment}
                </p>
              )}
              <p className="text-[11px] text-slate-400">
                {new Date(rev.createdAt).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </p>
            </div>
          ))}

          {reviewData?.pagination?.totalPages > 1 && (
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="xs"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="xs"
                disabled={!reviewData?.pagination?.hasNextPage}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Write a Review Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="border-white/15 bg-[#111524] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Write a Verified Review</DialogTitle>
            <DialogDescription>
              Share your experience collaborating with this creator (1 review
              per month).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitReview} className="space-y-4">
            {modalError && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                {modalError}
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">
                Rating <span className="text-red-500">*</span>
              </Label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setRating(s)}
                    className="rounded-lg p-1 text-amber-400 transition-transform hover:scale-110"
                    aria-label={`${s} star`}
                  >
                    <Star
                      className="h-6 w-6"
                      fill={s <= rating ? "currentColor" : "none"}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="review-comment" className="text-xs font-medium">
                Description <span className="text-red-500">*</span>
              </Label>
              <Textarea
                id="review-comment"
                rows={4}
                maxLength={1000}
                required
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share quality of content, timeliness, and overall experience..."
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Review
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
