import api from "./api";

export const influencerService = {
  async list(params = {}) {
    const { data } = await api.get("/influencers", { params });
    return data.data;
  },

  async getById(id) {
    const { data } = await api.get(`/influencers/${id}`);
    return data.data;
  },

  async getMe() {
    const { data } = await api.get("/influencers/me");
    return data.data;
  },

  async updateMe(payload) {
    const { data } = await api.put("/influencers/me", payload);
    return data.data;
  },

  async getMyLeads(params = {}) {
    const { data } = await api.get("/influencers/me/leads", { params });
    return data.data;
  },
};
