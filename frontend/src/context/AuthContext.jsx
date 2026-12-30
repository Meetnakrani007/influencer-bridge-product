import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { authService } from "@/services/auth.service";
import { tokenStorage } from "@/services/api";

const AuthContext = createContext(null);

function mergeUserWithSubscription(rawData) {
  const baseUser = rawData?.user || rawData;
  if (!baseUser) return null;
  const subFields =
    baseUser.role === "INFLUENCER"
      ? {
          subscriptionStatus:
            rawData?.subscriptionStatus ||
            baseUser.subscriptionStatus ||
            rawData?.profile?.subscriptionStatus ||
            "pending_payment",
          isVerified:
            typeof rawData?.isVerified === "boolean"
              ? rawData.isVerified
              : typeof baseUser.isVerified === "boolean"
              ? baseUser.isVerified
              : Boolean(rawData?.profile?.isVerified),
          subscriptionExpiresAt:
            rawData?.subscriptionExpiresAt ||
            baseUser.subscriptionExpiresAt ||
            rawData?.profile?.subscriptionExpiresAt ||
            null,
          nextPayableAmount:
            rawData?.nextPayableAmount ?? baseUser.nextPayableAmount ?? 999,
          wasCustomPrice:
            rawData?.wasCustomPrice ?? baseUser.wasCustomPrice ?? false,
          defaultMonthlyPrice:
            rawData?.defaultMonthlyPrice ?? baseUser.defaultMonthlyPrice ?? 999,
          influencerProfileId:
            rawData?.profile?._id || baseUser.influencerProfileId || null,
        }
      : {};
  return { ...baseUser, ...subFields };
}

export function isInfluencerSubscriptionLocked(user) {
  if (!user || user.role !== "INFLUENCER") return false;
  return (
    user.subscriptionStatus === "expired" ||
    user.subscriptionStatus === "pending_payment" ||
    user.isVerified === false
  );
}

export function getHomePathForUser(user) {
  if (!user) return "/";
  if (user.role === "ADMIN") return "/admin";
  if (user.role === "INFLUENCER") {
    return isInfluencerSubscriptionLocked(user)
      ? "/subscription/activate"
      : "/insights";
  }
  return "/explore";
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokenStorage.getAccessToken()));

  const hydrateUser = useCallback(async () => {
    const token = tokenStorage.getAccessToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const data = await authService.me();
      setUser(mergeUserWithSubscription(data));
    } catch (err) {
      const status = err?.response?.status;
      if (status === 401) {
        tokenStorage.clear();
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    hydrateUser();
  }, [hydrateUser]);

  useEffect(() => {
    function handleAuthExpired() {
      setUser(null);
    }
    function handleSubExpired(e) {
      const detail = e?.detail || {};
      setUser((prev) =>
        prev && prev.role === "INFLUENCER"
          ? {
              ...prev,
              subscriptionStatus: "expired",
              isVerified: false,
              nextPayableAmount:
                detail.payableAmount ?? prev.nextPayableAmount ?? 999,
            }
          : prev
      );
      if (!window.location.pathname.startsWith("/subscription")) {
        window.location.assign("/subscription/activate");
      }
    }
    function handleEmailNotVerified() {
      if (
        !window.location.pathname.startsWith("/verify-email") &&
        !window.location.pathname.startsWith("/login")
      ) {
        const emailParam = user?.email
          ? `?email=${encodeURIComponent(user.email)}`
          : "";
        window.location.assign(`/verify-email-sent${emailParam}`);
      }
    }

    window.addEventListener("ib:auth-expired", handleAuthExpired);
    window.addEventListener("ib:subscription-expired", handleSubExpired);
    window.addEventListener("ib:email-not-verified", handleEmailNotVerified);
    return () => {
      window.removeEventListener("ib:auth-expired", handleAuthExpired);
      window.removeEventListener("ib:subscription-expired", handleSubExpired);
      window.removeEventListener(
        "ib:email-not-verified",
        handleEmailNotVerified
      );
    };
  }, [user?.email]);

  const login = useCallback(async (credentials) => {
    const data = await authService.login(credentials);
    if (data?.requires2FA) {
      return data;
    }
    tokenStorage.setTokens({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    let hydrated = mergeUserWithSubscription(data);
    try {
      const meData = await authService.me();
      hydrated = mergeUserWithSubscription(meData);
    } catch {
      // Fall back to login payload
    }
    setUser(hydrated);
    return { requires2FA: false, user: hydrated };
  }, []);

  const registerUser = useCallback(async (payload) => {
    const data = await authService.register(payload);
    return data;
  }, []);

  const googleLogin = useCallback(async ({ idToken, role = "business" }) => {
    const data = await authService.googleAuth({ idToken, role });
    if (data?.requiresEmailVerification) {
      return data;
    }
    tokenStorage.setTokens({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    let hydrated = mergeUserWithSubscription(data);
    try {
      const meData = await authService.me();
      hydrated = mergeUserWithSubscription(meData);
    } catch {
      // Fall back to auth payload
    }
    setUser(hydrated);
    return { requiresEmailVerification: false, user: hydrated };
  }, []);

  const setSession = useCallback(
    ({ user: nextUser, accessToken, refreshToken, profile, ...rest }) => {
      if (accessToken || refreshToken) {
        tokenStorage.setTokens({ accessToken, refreshToken });
      }
      setUser(
        nextUser
          ? mergeUserWithSubscription({ user: nextUser, profile, ...rest })
          : null
      );
    },
    []
  );

  const setUserData = useCallback((nextUser) => {
    setUser((prev) =>
      nextUser ? mergeUserWithSubscription({ user: { ...prev, ...nextUser } }) : null
    );
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // Ignore network error on logout
    } finally {
      tokenStorage.clear();
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isSubscriptionLocked: isInfluencerSubscriptionLocked(user),
      loading,
      login,
      googleLogin,
      registerUser,
      setSession,
      setUserData,
      logout,
      refreshUser: hydrateUser,
    }),
    [
      user,
      loading,
      login,
      googleLogin,
      registerUser,
      setSession,
      setUserData,
      logout,
      hydrateUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
