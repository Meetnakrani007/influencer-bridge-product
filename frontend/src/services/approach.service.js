import api from "./api";

export const approachService = {
  async recordApproach(influencerId) {
    if (!influencerId) return null;
    try {
      const { data } = await api.post("/approaches", { influencerId });
      return data.data;
    } catch {
      return null;
    }
  },
};
