import api from "./api";

export const collaborationService = {
  async saveInfluencer(influencerId) {
    const { data } = await api.put(`/collaborations/saved/${influencerId}`);
    return data.data;
  },

  async unsaveInfluencer(influencerId) {
    const { data } = await api.delete(`/collaborations/saved/${influencerId}`);
    return data.data;
  },

  async toggleSaved(influencerId) {
    const { data } = await api.post(`/collaborations/saved/${influencerId}`);
    return data.data;
  },

  async listSaved(params = {}) {
    const { data } = await api.get("/collaborations/saved", { params });
    return data.data;
  },

  async getActiveWith(influencerId) {
    const { data } = await api.get(`/collaborations/active-with/${influencerId}`);
    return data.data;
  },

  async createRequest(payload) {
    const { data } = await api.post("/collaborations/requests", payload);
    return data.data;
  },

  async listMyRequests(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(
        ([, v]) => v !== undefined && v !== null && v !== ""
      )
    );
    const { data } = await api.get("/collaborations/requests/my", {
      params: cleanParams,
    });
    return data.data;
  },

  async listIncomingRequests(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(
        ([, v]) => v !== undefined && v !== null && v !== ""
      )
    );
    const { data } = await api.get("/collaborations/requests/incoming", {
      params: cleanParams,
    });
    return data.data;
  },

  async getRequestById(id) {
    const { data } = await api.get(`/collaborations/requests/${id}`);
    return data.data;
  },

  async updateStatus(id, payload) {
    const { data } = await api.patch(
      `/collaborations/requests/${id}/status`,
      payload
    );
    return data.data;
  },

  async updatePrivateStatus(id, payload) {
    const { data } = await api.patch(
      `/collaborations/requests/${id}/private-status`,
      payload
    );
    return data.data;
  },
};
