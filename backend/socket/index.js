const { Server } = require("socket.io");

let io = null;

const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:5173",
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  io.on("connection", (socket) => {
    console.log(`[Socket.io] Client connected: ${socket.id}`);

    // Join Event Room (for live timer, announcements, submission updates)
    socket.on("join_event", (eventId) => {
      if (eventId) {
        socket.join(`event_${eventId}`);
        console.log(`[Socket.io] Socket ${socket.id} joined event_${eventId}`);
      }
    });

    socket.on("leave_event", (eventId) => {
      if (eventId) {
        socket.leave(`event_${eventId}`);
      }
    });

    // Join Community Channel Room (for live chat & polls)
    socket.on("join_channel", (channelId) => {
      if (channelId) {
        socket.join(`channel_${channelId}`);
      }
    });

    socket.on("leave_channel", (channelId) => {
      if (channelId) {
        socket.leave(`channel_${channelId}`);
      }
    });

    // Live Timer Controls (Organizer override broadcast)
    socket.on("timer_control", (data) => {
      if (data?.eventId) {
        socket.to(`event_${data.eventId}`).emit("timer_sync", data);
      }
    });

    // Push Announcements Live
    socket.on("announcement_push", (data) => {
      if (data?.eventId) {
        socket.to(`event_${data.eventId}`).emit("announcement_live", data);
      }
    });

    socket.on("disconnect", () => {
      console.log(`[Socket.io] Client disconnected: ${socket.id}`);
    });
  });

  return io;
};

const getIO = () => {
  return io;
};

module.exports = { initSocket, getIO };
