import api from "./api";

export const chatService = {
  async listConversations(params = {}) {
    const { data } = await api.get("/chat/conversations", { params });
    return data.data;
  },

  async getMessages(conversationId, params = {}) {
    const { data } = await api.get(
      `/chat/conversations/${conversationId}/messages`,
      { params }
    );
    return data.data;
  },

  async sendMessage(conversationId, content) {
    const { data } = await api.post(
      `/chat/conversations/${conversationId}/messages`,
      { content }
    );
    return data.data;
  },

  async sendWithAttachments(conversationId, content, files = []) {
    const formData = new FormData();
    if (content) formData.append("content", content);
    files.forEach((file) => formData.append("files", file));
    const { data } = await api.post(
      `/chat/conversations/${conversationId}/attachments`,
      formData,
      { headers: { "Content-Type": "multipart/form-data" } }
    );
    return data.data;
  },

  async markRead(conversationId) {
    const { data } = await api.patch(`/chat/conversations/${conversationId}/read`);
    return data.data;
  },

  async reportMessage(messageId, reason) {
    const { data } = await api.post(`/chat/messages/${messageId}/report`, {
      reason,
    });
    return data.data;
  },

  async deleteConversation(conversationId) {
    const { data } = await api.delete(`/chat/conversations/${conversationId}`);
    return data.data;
  },
};
