const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

let io = null;

/**
 * Validates resource-level ownership for privileged event operations.
 * System administrators are permitted across all events.
 * Organizers must match the event's organizer ID.
 */
const verifyEventOwnership = async (eventId, user) => {
  if (!eventId || !user) return false;
  if (user.role === "admin") return true;

  try {
    const Event = require("../models/Event");
    const event = await Event.findById(eventId).select("organizer");
    if (!event || !event.organizer) return false;
    return event.organizer.toString() === user._id.toString();
  } catch (err) {
    return false;
  }
};

const initSocket = (httpServer) => {
  const clientUrl = process.env.CLIENT_URL || process.env.FRONTEND_URL || "http://localhost:5173";

  io = new Server(httpServer, {
    cors: {
      origin: clientUrl,
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  // Authentication Middleware for incoming socket connections
  io.use(async (socket, next) => {
    try {
      const rawToken =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization;

      if (!rawToken) {
        // Allow unauthenticated connection for guest viewers (read-only for public live timers)
        socket.user = null;
        return next();
      }

      const token = rawToken.startsWith("Bearer ")
        ? rawToken.slice(7).trim()
        : rawToken.trim();

      if (!token || token === "null" || token === "undefined") {
        socket.user = null;
        return next();
      }

      if (!process.env.JWT_SECRET) {
        socket.user = null;
        return next();
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select("role name email isVerified");

      if (user && user.isVerified) {
        socket.user = user;
      } else {
        socket.user = null;
      }

      next();
    } catch (err) {
      // Allow guest connection even if token verification fails, but with no user context
      socket.user = null;
      next();
    }
  });

  io.on("connection", (socket) => {
    console.log(`[Socket.io] Client connected: ${socket.id} (Authenticated: ${!!socket.user})`);

    // Join Event Room (for live timer, announcements, submission updates)
    socket.on("join_event", (eventId) => {
      if (eventId && typeof eventId === "string" && eventId.length <= 64) {
        socket.join(`event_${eventId}`);
        console.log(`[Socket.io] Socket ${socket.id} joined event_${eventId}`);
      }
    });

    socket.on("leave_event", (eventId) => {
      if (eventId && typeof eventId === "string" && eventId.length <= 64) {
        socket.leave(`event_${eventId}`);
      }
    });

    // Join Community Channel Room (for live chat & polls)
    socket.on("join_channel", (channelId) => {
      if (channelId && typeof channelId === "string" && channelId.length <= 64) {
        socket.join(`channel_${channelId}`);
      }
    });

    socket.on("leave_channel", (channelId) => {
      if (channelId && typeof channelId === "string" && channelId.length <= 64) {
        socket.leave(`channel_${channelId}`);
      }
    });

    // Live Timer Controls (Resource-level authorization: event organizer or administrator)
    socket.on("timer_control", async (data) => {
      if (!socket.user || !["organizer", "admin"].includes(socket.user.role)) {
        return socket.emit("socket_error", {
          message: "Unauthorized: Only event organizers or administrators can control the event timer.",
        });
      }

      if (!data?.eventId) {
        return socket.emit("socket_error", {
          message: "Event ID is required for timer control.",
        });
      }

      const isOwner = await verifyEventOwnership(data.eventId, socket.user);
      if (!isOwner) {
        return socket.emit("socket_error", {
          message: "Forbidden: You are not authorized to control the timer for this event.",
        });
      }

      socket.to(`event_${data.eventId}`).emit("timer_sync", data);
    });

    // Push Announcements Live (Resource-level authorization: event organizer or administrator)
    socket.on("announcement_push", async (data) => {
      if (!socket.user || !["organizer", "admin"].includes(socket.user.role)) {
        return socket.emit("socket_error", {
          message: "Unauthorized: Only event organizers or administrators can broadcast live announcements.",
        });
      }

      if (!data?.eventId) {
        return socket.emit("socket_error", {
          message: "Event ID is required for announcement broadcast.",
        });
      }

      const isOwner = await verifyEventOwnership(data.eventId, socket.user);
      if (!isOwner) {
        return socket.emit("socket_error", {
          message: "Forbidden: You are not authorized to broadcast announcements for this event.",
        });
      }

      socket.to(`event_${data.eventId}`).emit("announcement_live", data);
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

module.exports = { initSocket, getIO, verifyEventOwnership };
