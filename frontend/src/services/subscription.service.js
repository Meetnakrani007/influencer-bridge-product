import api from "./api";

export const subscriptionService = {
  async getStatus() {
    const { data } = await api.get("/subscription/status");
    return data.data;
  },

  async createRenewalOrder() {
    const { data } = await api.post("/subscription/renew/create-order", {});
    return data.data;
  },

  async verifyRenewalOrder({
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature = "",
    orderId,
    paymentId,
    signature,
  }) {
    const { data } = await api.post("/subscription/renew/verify", {
      razorpay_order_id: razorpay_order_id || orderId,
      razorpay_payment_id: razorpay_payment_id || paymentId,
      razorpay_signature: razorpay_signature ?? signature ?? "",
    });
    return data.data;
  },
};
