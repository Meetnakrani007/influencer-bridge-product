import axios from "axios";
import toast from "react-hot-toast";

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5002/api/v1";

export const SOCKET_URL = API_BASE_URL.replace(/\/api\/v1\/?$/, "");

const ACCESS_TOKEN_KEY = "ib_access_token";
const REFRESH_TOKEN_KEY = "ib_refresh_token";

export const tokenStorage = {
  getAccessToken: () => localStorage.getItem(ACCESS_TOKEN_KEY),
  getRefreshToken: () => localStorage.getItem(REFRESH_TOKEN_KEY),
  setTokens: ({ accessToken, refreshToken }) => {
    if (accessToken) localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },
  clear: () => {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = tokenStorage.getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;
let failedQueue = [];
let lastRateToastAt = 0;

function processQueue(error, token = null) {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const errorCode = error.response?.data?.code;
    const requestUrl = originalRequest?.url || "";

    // Non-destructive warning on generic RATE_LIMITED 429s — NEVER wipe tokens or log out
    if (status === 429 && errorCode === "RATE_LIMITED") {
      const now = Date.now();
      if (now - lastRateToastAt > 4000) {
        lastRateToastAt = now;
        toast("You're moving fast — wait a second and try again.", {
          icon: "⏳",
          duration: 3000,
        });
      }
      return Promise.reject(error);
    }

    const isAuthRoute =
      requestUrl.includes("/auth/login") ||
      requestUrl.includes("/auth/refresh") ||
      requestUrl.includes("/auth/register") ||
      requestUrl.includes("/auth/google") ||
      requestUrl.includes("/auth/verify-email") ||
      requestUrl.includes("/auth/resend-verification") ||
      requestUrl.includes("/auth/business/register") ||
      requestUrl.includes("/auth/forgot-password") ||
      requestUrl.includes("/auth/reset-password") ||
      requestUrl.includes("/auth/2fa/recover") ||
      requestUrl.includes("/auth/change-password") ||
      requestUrl.includes("/auth/2fa/disable");

    if (
      status === 403 &&
      errorCode === "EMAIL_NOT_VERIFIED" &&
      !requestUrl.includes("/auth/login")
    ) {
      window.dispatchEvent(
        new CustomEvent("ib:email-not-verified", {
          detail: {
            message: error.response?.data?.message,
          },
        })
      );
      return Promise.reject(error);
    }

    if (
      status === 403 &&
      errorCode === "SUBSCRIPTION_EXPIRED" &&
      !requestUrl.includes("/subscription/")
    ) {
      window.dispatchEvent(
        new CustomEvent("ib:subscription-expired", {
          detail: error.response?.data?.data || {},
        })
      );
      return Promise.reject(error);
    }

    // Trigger live ban popup immediately if server reports ACCOUNT_BANNED on an active session
    if (status === 403 && errorCode === "ACCOUNT_BANNED" && !isAuthRoute) {
      window.dispatchEvent(
        new CustomEvent("ib:moderation-strike", {
          detail: error.response?.data?.strikeInfo || {
            strikeCount: 3,
            action: "PERMANENT_BAN",
            timeoutUntil: null,
            reason:
              error.response?.data?.message ||
              "Repeated moderation violations.",
            title: "Strike 3 of 3 — Account Permanently Banned",
            message:
              "Your account has been permanently banned due to repeated moderation violations. This email and phone number can no longer be used to register on InfluencerBridge.",
          },
        })
      );
      return Promise.reject(error);
    }

    if (status === 401 && !originalRequest?._retry && !isAuthRoute) {
      const refreshToken = tokenStorage.getRefreshToken();
      if (!refreshToken) {
        tokenStorage.clear();
        window.dispatchEvent(new CustomEvent("ib:auth-expired"));
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((newToken) => {
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const { data } = await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          { refreshToken },
          { withCredentials: true }
        );
        const tokens = data?.data;
        if (!tokens?.accessToken) {
          throw Object.assign(new Error("Refresh failed"), {
            response: { status: 401 },
          });
        }
        tokenStorage.setTokens(tokens);
        processQueue(null, tokens.accessToken);
        originalRequest.headers.Authorization = `Bearer ${tokens.accessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        // Clear session ONLY if /auth/refresh explicitly returned 401 (expired/revoked)
        if (refreshError?.response?.status === 401) {
          tokenStorage.clear();
          window.dispatchEvent(new CustomEvent("ib:auth-expired"));
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default api;
