import api from "./api";

export const reviewService = {
  async getInfluencerReviews(influencerId, { page = 1, limit = 10 } = {}) {
    const { data } = await api.get(`/reviews/influencer/${influencerId}`, {
      params: { page, limit },
    });
    return data.data;
  },

  async createReview(payload) {
    const { data } = await api.post("/reviews", payload);
    return data.data;
  },
};
