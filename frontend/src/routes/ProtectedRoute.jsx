import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Skeleton } from "@/components/ui/skeleton";

export default function ProtectedRoute({
  children,
  allowExpiredSubscription = false,
  allowUnverified = false,
}) {
  const { user, isAuthenticated, isSubscriptionLocked, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-12">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!allowUnverified && user?.isEmailVerified === false) {
    const emailParam = user?.email
      ? `?email=${encodeURIComponent(user.email)}`
      : "";
    return <Navigate to={`/verify-email-sent${emailParam}`} replace />;
  }

  if (
    !allowExpiredSubscription &&
    user?.role === "INFLUENCER" &&
    isSubscriptionLocked
  ) {
    return <Navigate to="/subscription/activate" replace />;
  }

  return children;
}
