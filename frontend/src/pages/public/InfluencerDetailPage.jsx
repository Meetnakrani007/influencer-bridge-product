import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowLeft, AlertCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { influencerService } from "@/services/influencer.service";
import { collaborationService } from "@/services/collaboration.service";
import { getApiErrorMessage } from "@/utils/formatters";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import InfluencerDetailPanel from "@/components/cards/InfluencerDetailPanel";
import { FadeUp } from "@/components/common/MotionPrimitives";

export default function InfluencerDetailPage() {
  const { id } = useParams();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [influencer, setInfluencer] = useState(null);
  const [isSaved, setIsSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    influencerService
      .getById(id)
      .then((data) => {
        if (!active) return;
        setInfluencer(data?.influencer || data || null);
      })
      .catch((err) => {
        if (!active) return;
        setError(getApiErrorMessage(err, "Creator profile not found."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    if (isAuthenticated) {
      collaborationService
        .listSaved({ page: 1, limit: 50 })
        .then((data) => {
          if (!active) return;
          const found = (data?.items || []).some(
            (item) => (item?.influencer?._id || item?._id) === id
          );
          setIsSaved(found);
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [id, isAuthenticated]);

  const handleToggleSave = async (influencerId) => {
    if (!isAuthenticated) {
      toast("Log in to bookmark creators");
      navigate("/login");
      return;
    }
    const prev = isSaved;
    setIsSaved(!prev);
    try {
      const res = await collaborationService.toggleSaved(influencerId);
      setIsSaved(Boolean(res?.saved));
      toast.success(res?.saved ? "Creator saved" : "Removed from saved");
    } catch (err) {
      setIsSaved(prev);
      toast.error(getApiErrorMessage(err, "Could not update bookmark"));
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-5">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/" className="gap-1.5 text-muted-foreground">
          <ArrowLeft className="h-4 w-4" />
          Back to Discover
        </Link>
      </Button>

      {loading ? (
        <div className="rounded-xl border border-border bg-white p-6 space-y-4">
          <div className="flex items-center gap-4">
            <Skeleton className="h-14 w-14 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-3 w-32" />
            </div>
          </div>
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : error || !influencer ? (
        <div className="rounded-xl border border-border bg-white p-10 text-center space-y-3">
          <AlertCircle className="mx-auto h-9 w-9 text-muted-foreground" />
          <h2 className="text-base font-semibold">Creator not found</h2>
          <p className="text-xs text-muted-foreground">{error}</p>
          <Button variant="outline" size="sm" asChild>
            <Link to="/">Browse All Creators</Link>
          </Button>
        </div>
      ) : (
        <FadeUp>
          <InfluencerDetailPanel
            influencer={influencer}
            isSaved={isSaved}
            onToggleSave={handleToggleSave}
          />
        </FadeUp>
      )}
    </div>
  );
}
