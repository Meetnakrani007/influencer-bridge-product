import api from "./api";

export const adminService = {
  async getStats() {
    const { data } = await api.get("/admin/stats");
    return data.data;
  },

  async listInfluencers(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(
        ([, v]) => v !== undefined && v !== null && v !== ""
      )
    );
    const { data } = await api.get("/admin/influencers", {
      params: cleanParams,
    });
    return data.data;
  },

  async createInfluencer(payload) {
    const { data } = await api.post("/admin/influencers", payload);
    return data.data;
  },

  async updateInfluencerStatus(id, payload) {
    const { data } = await api.patch(`/admin/influencers/${id}/status`, payload);
    return data.data;
  },

  async bulkImportCsv(file) {
    const formData = new FormData();
    formData.append("file", file);
    const { data } = await api.post("/admin/influencers/bulk-import", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data.data;
  },

  async getModerationReports() {
    const { data } = await api.get("/admin/moderation/reports");
    return data.data;
  },

  async purgeMessage(messageId) {
    const { data } = await api.delete(`/admin/moderation/messages/${messageId}`);
    return data.data;
  },

  async reindexEmbeddings(force = false) {
    const { data } = await api.post(
      `/admin/embeddings/reindex${force ? "?force=true" : ""}`
    );
    return data.data;
  },

  async getGlobalPricing() {
    const { data } = await api.get("/admin/pricing/global");
    return data.data;
  },

  async updateGlobalPricing(defaultInfluencerMonthlyPrice) {
    const { data } = await api.patch("/admin/pricing/global", {
      defaultInfluencerMonthlyPrice,
    });
    return data.data;
  },

  async updateCustomPrice(influencerId, payload) {
    const { data } = await api.patch(
      `/admin/influencers/${influencerId}/custom-price`,
      payload
    );
    return data.data;
  },

  async getDashboardOverview(month) {
    const { data } = await api.get("/admin/dashboard/overview", {
      params: month ? { month } : undefined,
    });
    return data.data;
  },

  async getDashboardCreators(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(
        ([, v]) => v !== undefined && v !== null && v !== ""
      )
    );
    const { data } = await api.get("/admin/dashboard/creators", {
      params: cleanParams,
    });
    return data.data;
  },

  async getInfluencerLogs(influencerId) {
    const { data } = await api.get(`/admin/logs/influencers/${influencerId}`);
    return data.data;
  },

  async recomputeLogs(month) {
    const { data } = await api.post(
      "/admin/logs/recompute",
      month ? { month } : {}
    );
    return data.data;
  },

  async getBotStats() {
    const { data } = await api.get("/admin/bot/stats");
    return data.data;
  },

  async reindexBotVectors(monthKey) {
    const { data } = await api.post(
      "/admin/bot/reindex",
      monthKey ? { monthKey } : {}
    );
    return data.data;
  },
};
