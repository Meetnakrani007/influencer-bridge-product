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
      setUser(data?.user || null);
    } catch (err) {
      // Only clear tokens when refresh explicitly returned 401 (handled by api.js)
      // NEVER wipe session on 429, 500, 502, 503, or temporary network timeout!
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
    window.addEventListener("ib:auth-expired", handleAuthExpired);
    return () => window.removeEventListener("ib:auth-expired", handleAuthExpired);
  }, []);

  const login = useCallback(async (credentials) => {
    const data = await authService.login(credentials);
    if (data?.requires2FA) {
      return data;
    }
    tokenStorage.setTokens({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    setUser(data.user);
    return { requires2FA: false, user: data.user };
  }, []);

  const registerUser = useCallback(async (payload) => {
    const data = await authService.registerBusiness(payload);
    tokenStorage.setTokens({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    setUser(data.user);
    return data.user;
  }, []);

  const setSession = useCallback(({ user: nextUser, accessToken, refreshToken }) => {
    if (accessToken || refreshToken) {
      tokenStorage.setTokens({ accessToken, refreshToken });
    }
    setUser(nextUser || null);
  }, []);

  const setUserData = useCallback((nextUser) => {
    setUser(nextUser || null);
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
      loading,
      login,
      registerUser,
      setSession,
      setUserData,
      logout,
      refreshUser: hydrateUser,
    }),
    [user, loading, login, registerUser, setSession, setUserData, logout, hydrateUser]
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
