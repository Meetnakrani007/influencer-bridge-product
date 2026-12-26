import api from "./api";

export const paymentService = {
  async initiateInfluencerPayment(payload) {
    const { data } = await api.post(
      "/auth/influencer/initiate-payment",
      payload
    );
    return data.data;
  },

  async completeInfluencerRegistration(payload) {
    const { data } = await api.post(
      "/auth/influencer/complete-registration",
      payload
    );
    return data.data;
  },
};
