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
};
