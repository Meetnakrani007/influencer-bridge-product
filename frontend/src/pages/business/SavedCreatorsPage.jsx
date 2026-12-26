import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { Users } from "lucide-react";
import { collaborationService } from "@/services/collaboration.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { normalizeCreator } from "@/utils/normalizeCreator";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import CreatorCard from "@/components/cards/CreatorCard";
import { FadeUp } from "@/components/common/MotionPrimitives";

export default function SavedCreatorsPage() {
  const [savedItems, setSavedItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadSaved = useCallback(async () => {
    setLoading(true);
    try {
      const res = await collaborationService.listSaved({ page: 1, limit: 50 });
      setSavedItems(res?.items || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load saved creators"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSaved();
  }, [loadSaved]);

  const handleUnsave = async (influencerId) => {
    try {
      await collaborationService.unsaveInfluencer(influencerId);
      setSavedItems((prev) =>
        prev.filter((item) => {
          const inf = normalizeCreator(item?.influencer || item);
          return inf?._id !== influencerId;
        })
      );
      window.dispatchEvent(new CustomEvent("ib:saved-updated"));
      toast.success("Removed from saved");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not remove bookmark"));
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <FadeUp className="space-y-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Saved Creators
        </h1>
        <p className="text-sm text-muted-foreground">
          Your bookmarked creators ready for upcoming campaigns.
        </p>
      </FadeUp>

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-52 w-full rounded-2xl" />
          ))}
        </div>
      ) : savedItems.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-border bg-card p-12 text-center">
          <Users className="mx-auto h-9 w-9 text-muted-foreground/50" />
          <p className="text-sm font-medium text-foreground">
            No saved creators yet
          </p>
          <Link
            to="/explore"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Explore Creators
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {savedItems.map((entry) => {
            const influencer = normalizeCreator(entry?.influencer || entry);
            if (!influencer) return null;
            return (
              <CreatorCard
                key={influencer._id}
                influencer={influencer}
                isSaved
                onToggleSave={handleUnsave}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
