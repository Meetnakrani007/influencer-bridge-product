import api from "./api";

export const outreachService = {
  async logClick({ influencerId, channel, searchQuery, message }) {
    try {
      const { data } = await api.post("/outreach/log", {
        influencerId,
        channel,
        ...(searchQuery ? { searchQuery } : {}),
        ...(message ? { message } : {}),
      });
      return data.data;
    } catch {
      // Non-blocking per AGENTS.md invariant #5
      return null;
    }
  },
};
