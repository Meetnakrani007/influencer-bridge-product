import api from "./api";

export const searchService = {
  async filterSearch(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(
        ([, v]) => v !== undefined && v !== null && v !== ""
      )
    );
    const { data } = await api.get("/search/filters", { params: cleanParams });
    return data.data;
  },

  async chatSearch({ query, filters = {}, limit = 10 }) {
    const cleanFilters = Object.fromEntries(
      Object.entries(filters).filter(
        ([, v]) => v !== undefined && v !== null && v !== ""
      )
    );
    const { data } = await api.post("/search/chat", {
      query,
      filters: cleanFilters,
      limit,
    });
    return data.data;
  },
};
