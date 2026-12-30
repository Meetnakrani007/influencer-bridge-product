import { Navigate, useLocation } from "react-router-dom";
import { getHomePathForUser, useAuth } from "@/context/AuthContext";
import { Skeleton } from "@/components/ui/skeleton";

export default function RoleRoute({
  allowedRoles = [],
  allowExpiredSubscription = false,
  children,
}) {
  const { user, isAuthenticated, isSubscriptionLocked, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-12">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (user?.isEmailVerified === false) {
    const emailParam = user?.email
      ? `?email=${encodeURIComponent(user.email)}`
      : "";
    return <Navigate to={`/verify-email-sent${emailParam}`} replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user?.role)) {
    return <Navigate to={getHomePathForUser(user)} replace />;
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
