import api from "./api";

export const insightsService = {
  async getSummary(month) {
    const { data } = await api.get("/insights/summary", {
      params: month ? { month } : undefined,
    });
    return data.data;
  },

  async listDeals({ month, page = 1, limit = 50 } = {}) {
    const { data } = await api.get("/insights/deals", {
      params: { ...(month ? { month } : {}), page, limit },
    });
    return data.data;
  },

  async createDeal(payload) {
    const { data } = await api.post("/insights/deals", payload);
    return data.data;
  },

  async updateDeal(dealId, payload) {
    const { data } = await api.patch(`/insights/deals/${dealId}`, payload);
    return data.data;
  },

  async deleteDeal(dealId) {
    const { data } = await api.delete(`/insights/deals/${dealId}`);
    return data.data;
  },
};
