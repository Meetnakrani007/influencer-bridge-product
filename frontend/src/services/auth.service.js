import api from "./api";

export const authService = {
  async register(payload) {
    const { data } = await api.post("/auth/register", payload);
    return data.data;
  },

  async verifyEmailGet(token) {
    const { data } = await api.get("/auth/verify-email", { params: { token } });
    return data.data;
  },

  async verifyEmailPost(token) {
    const { data } = await api.post("/auth/verify-email", { token });
    return data.data;
  },

  async resendVerification(email) {
    const { data } = await api.post("/auth/resend-verification", { email });
    return data.data;
  },

  async googleAuth(payload) {
    const { data } = await api.post("/auth/google", payload);
    return data.data;
  },

  async login(payload) {
    const { data } = await api.post("/auth/login", payload);
    return data.data;
  },

  async verifyLogin2FA(payload) {
    const { data } = await api.post("/auth/login/verify-2fa", payload);
    return data.data;
  },

  async send2FARecoveryOtp(twoFactorToken) {
    const { data } = await api.post("/auth/2fa/recover/send-otp", {
      twoFactorToken,
    });
    return data.data;
  },

  async verify2FARecoveryOtp({ twoFactorToken, otp }) {
    const { data } = await api.post("/auth/2fa/recover/verify", {
      twoFactorToken,
      otp,
    });
    return data.data;
  },

  async setup2FA() {
    const { data } = await api.post("/auth/2fa/setup");
    return data.data;
  },

  async verifySetup2FA(code) {
    const { data } = await api.post("/auth/2fa/verify-setup", { code });
    return data.data;
  },

  async disable2FA(payload) {
    const { data } = await api.post("/auth/2fa/disable", payload);
    return data.data;
  },

  async regenerateBackupCodes(code) {
    const { data } = await api.post("/auth/2fa/regenerate-backup-codes", {
      code,
    });
    return data.data;
  },

  async forgotPassword(email) {
    const { data } = await api.post("/auth/forgot-password", { email });
    return data.data;
  },

  async resetPassword(payload) {
    const { data } = await api.post("/auth/reset-password", payload);
    return data.data;
  },

  async changePassword(payload) {
    const { data } = await api.patch("/auth/change-password", payload);
    return data.data;
  },

  async registerBusiness(payload) {
    const { data } = await api.post("/auth/business/register", payload);
    return data.data;
  },

  async me() {
    const { data } = await api.get("/auth/me");
    return data.data;
  },

  async updateMe(payload) {
    const { data } = await api.patch("/auth/me", payload);
    return data.data;
  },

  async logout() {
    const { data } = await api.post("/auth/logout");
    return data;
  },
};
