import api from "./api";

export const faqService = {
  async list(category) {
    const params = category && category !== "ALL" ? { category } : {};
    const { data } = await api.get("/faqs", { params });
    return data.data;
  },
};
