import api from "./api";

export const botService = {
  async query({ query, topK = 5, monthKey, history = [] }) {
    const { data } = await api.post("/bot/query", {
      query,
      topK,
      ...(monthKey ? { monthKey } : {}),
      ...(history.length > 0 ? { history } : {}),
    });
    return data.data;
  },

  async retrieve({ query, topK = 5, monthKey }) {
    const { data } = await api.post("/bot/retrieve", {
      query,
      topK,
      ...(monthKey ? { monthKey } : {}),
    });
    return data.data;
  },
};
