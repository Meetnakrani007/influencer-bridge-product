import { Navigate } from "react-router-dom";
import { getHomePathForUser, useAuth } from "@/context/AuthContext";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Allows guests and BUSINESS users only.
 * ADMIN redirects to /admin; INFLUENCER redirects to /insights (or /subscription/activate if expired).
 */
export default function GuestOrBusinessRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-12">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }

  if (user?.role === "ADMIN" || user?.role === "INFLUENCER") {
    return <Navigate to={getHomePathForUser(user)} replace />;
  }

  return children;
}
