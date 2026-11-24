import api from "./api.js";

const eventService = {
  getAllEvents: async (params = {}) => {
    const res = await api.get("/events", { params });
    return res.data;
  },

  getOrganizerEvents: async () => {
    const res = await api.get("/events/organizer");
    return res.data;
  },

  getEventById: async (id) => {
    if (!id || id === "undefined" || id === "null") {
      throw new Error("Invalid or missing event ID.");
    }
    const res = await api.get(`/events/${id}`);
    return res.data;
  },

  createEvent: async (data) => {
    const res = await api.post("/events", data);
    return res.data;
  },

  updateEvent: async (id, data) => {
    if (!id || id === "undefined" || id === "null") {
      throw new Error("Invalid or missing event ID.");
    }
    const res = await api.put(`/events/${id}`, data);
    return res.data;
  },

  deleteEvent: async (id) => {
    if (!id || id === "undefined" || id === "null") {
      throw new Error("Invalid or missing event ID.");
    }
    const res = await api.delete(`/events/${id}`);
    return res.data;
  },

  updateEventStatus: async (id, status) => {
    if (!id || id === "undefined" || id === "null") {
      throw new Error("Invalid or missing event ID.");
    }
    const res = await api.put(`/events/${id}/status`, { status });
    return res.data;
  },

  aiGenerateIdea: async (topic, category) => {
    const res = await api.post("/events/ai-generate-idea", { topic, category });
    return res.data;
  }
};

export default eventService;
