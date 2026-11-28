const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Event = require("../models/Event");
const Community = require("../models/Community");
const Registration = require("../models/Registration");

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
    const event = await Event.findById(eventId).select("organizer");
    if (!event || !event.organizer) return false;
    return event.organizer.toString() === user._id.toString();
  } catch (err) {
    return false;
  }
};

/**
 * Validates whether a user (or guest) is authorized to access an event room.
 * - System administrators and event organizers always have full access.
 * - Assigned judges have access.
 * - Registered participants have access.
 * - For published/ongoing/completed public events, guest/public viewers have read-only access.
 * - Draft events are strictly restricted to organizers and administrators.
 * - Private events strictly require authorization (admin, organizer, judge, or registered participant).
 */
const verifyEventAccess = async (eventId, user) => {
  if (!eventId) {
    return { allowed: false, reason: "Event ID is required." };
  }

  try {
    const event = await Event.findById(eventId).select(
      "_id organizer visibility status judges"
    );

    if (!event) {
      return { allowed: false, reason: "Event not found." };
    }

    // Draft events can only be viewed by organizer or admin
    if (event.status === "draft") {
      if (
        user &&
        (user.role === "admin" ||
          (event.organizer &&
            event.organizer.toString() === user._id.toString()))
      ) {
        return { allowed: true, role: user.role === "admin" ? "admin" : "organizer", event };
      }
      return { allowed: false, reason: "Draft events are not accessible." };
    }

    // System administrator access
    if (user && user.role === "admin") {
      return { allowed: true, role: "admin", event };
    }

    // Event organizer access
    if (
      user &&
      event.organizer &&
      event.organizer.toString() === user._id.toString()
    ) {
      return { allowed: true, role: "organizer", event };
    }

    // Assigned judge panel access
    if (
      user &&
      event.judges &&
      event.judges.some(
        (j) =>
          (j.user && j.user.toString() === user._id.toString()) ||
          (user.email &&
            j.email &&
            j.email.toLowerCase() === user.email.toLowerCase())
      )
    ) {
      return { allowed: true, role: "judge", event };
    }

    // Registered participant access
    if (user) {
      const registration = await Registration.findOne({
        event: event._id,
        $or: [
          { participant: user._id },
          { "teamMembers.user": user._id },
          { "teamMembers.email": user.email?.toLowerCase() },
        ],
        status: "registered",
      });

      if (registration) {
        return { allowed: true, role: "participant", event, registration };
      }
    }

    // Public event access (read-only live timer & public announcements)
    if (event.visibility === "public") {
      return {
        allowed: true,
        role: user ? "viewer" : "guest",
        event,
        isPublicView: true,
      };
    }

    // Private event and user is not registered / authorized
    return {
      allowed: false,
      reason: user
        ? "Forbidden: You are not registered for this private event."
        : "Unauthorized: Authentication required to access private events.",
    };
  } catch (err) {
    console.error("[Socket.io] verifyEventAccess error:", err);
    return { allowed: false, reason: "Internal error checking event access." };
  }
};

/**
 * Validates whether a user is authorized to join a community channel.
 * Community channels are interactive spaces that require an authenticated user.
 * Access requires:
 * 1. Admin or event organizer, OR
 * 2. Assigned judge, OR
 * 3. Confirmed registered participant in the event.
 */
const verifyCommunityChannelAccess = async (communityId, channelId, user) => {
  if (!user) {
    return {
      allowed: false,
      status: 401,
      reason: "Unauthorized: Authentication required to access community channels.",
    };
  }

  if (!communityId || !channelId) {
    return {
      allowed: false,
      status: 400,
      reason: "Both communityId and channelId are required.",
    };
  }

  try {
    const community = await Community.findById(communityId).populate(
      "event",
      "organizer visibility status judges"
    );

    if (!community) {
      return { allowed: false, status: 404, reason: "Community not found." };
    }

    // Verify channel exists in this community
    const channelExists =
      community.channels &&
      community.channels.some((c) => c.id === channelId);

    if (!channelExists) {
      return {
        allowed: false,
        status: 404,
        reason: "Channel not found in this community.",
      };
    }

    // Admin override
    if (user.role === "admin") {
      return { allowed: true, community, channelId, role: "admin" };
    }

    // Event organizer override
    if (
      community.event &&
      community.event.organizer &&
      community.event.organizer.toString() === user._id.toString()
    ) {
      return { allowed: true, community, channelId, role: "organizer" };
    }

    // Existing community member
    const isMember =
      community.members &&
      community.members.some(
        (m) => m.user && m.user.toString() === user._id.toString()
      );

    if (isMember) {
      return { allowed: true, community, channelId, role: "member" };
    }

    // If not recorded in members yet, verify event-level permission to join
    if (community.event) {
      const isJudge =
        community.event.judges &&
        community.event.judges.some(
          (j) =>
            (j.user && j.user.toString() === user._id.toString()) ||
            (user.email &&
              j.email &&
              j.email.toLowerCase() === user.email.toLowerCase())
        );

      if (isJudge) {
        community.members.push({
          user: user._id,
          role: "moderator",
          joinedAt: new Date(),
        });
        await community.save();
        return { allowed: true, community, channelId, role: "moderator" };
      }

      const registration = await Registration.findOne({
        event: community.event._id,
        $or: [
          { participant: user._id },
          { "teamMembers.user": user._id },
          { "teamMembers.email": user.email?.toLowerCase() },
        ],
        status: "registered",
      });

      if (registration) {
        community.members.push({
          user: user._id,
          role: "member",
          joinedAt: new Date(),
        });
        await community.save();
        return { allowed: true, community, channelId, role: "member" };
      }
    }

    return {
      allowed: false,
      status: 403,
      reason:
        "Forbidden: You must be a confirmed registered participant or organizer to access this community channel.",
    };
  } catch (err) {
    console.error("[Socket.io] verifyCommunityChannelAccess error:", err);
    return {
      allowed: false,
      status: 500,
      reason: "Internal error checking community channel access.",
    };
  }
};

const initSocket = (httpServer) => {
  const clientUrl =
    process.env.CLIENT_URL || process.env.FRONTEND_URL || "http://localhost:5173";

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

      // Check if client explicitly requests unauthenticated guest connection
      if (
        !rawToken ||
        rawToken === "guest" ||
        rawToken === "null" ||
        rawToken === "undefined"
      ) {
        socket.user = null;
        socket.isGuest = true;
        return next();
      }

      const token =
        typeof rawToken === "string" && rawToken.startsWith("Bearer ")
          ? rawToken.slice(7).trim()
          : String(rawToken).trim();

      if (!token || token === "null" || token === "undefined") {
        socket.user = null;
        socket.isGuest = true;
        return next();
      }

      // If a non-empty token was provided, it MUST be valid. Do not silently downgrade invalid tokens to guests.
      if (!process.env.JWT_SECRET) {
        return next(
          new Error("Authentication error: Server JWT secret is not configured")
        );
      }

      let decoded;
      try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
      } catch (tokenErr) {
        return next(
          new Error("Authentication error: Invalid or expired token")
        );
      }

      if (!decoded || !decoded.id) {
        return next(
          new Error("Authentication error: Malformed token payload")
        );
      }

      const user = await User.findById(decoded.id).select(
        "_id role name email isVerified"
      );

      if (!user) {
        return next(
          new Error("Authentication error: User belonging to this token no longer exists")
        );
      }

      if (!user.isVerified) {
        return next(
          new Error("Authentication error: Account is not verified")
        );
      }

      socket.user = user;
      socket.isGuest = false;
      next();
    } catch (err) {
      return next(
        new Error("Authentication error: Unexpected error during handshake")
      );
    }
  });

  io.on("connection", (socket) => {
    console.log(
      `[Socket.io] Client connected: ${socket.id} (Authenticated: ${!!socket.user}, Role: ${socket.user?.role || "guest"})`
    );

    // Join Event Room (for live timer, announcements, submission updates)
    socket.on("join_event", async (data, callback) => {
      try {
        const eventId =
          typeof data === "object" && data !== null ? data.eventId : data;

        if (!eventId || typeof eventId !== "string" || eventId.length > 64) {
          const errMsg = "Invalid event ID provided.";
          socket.emit("socket_error", { message: errMsg });
          if (typeof callback === "function") callback({ error: errMsg });
          return;
        }

        const access = await verifyEventAccess(eventId, socket.user);
        if (!access.allowed) {
          const errMsg = access.reason || "Unauthorized to join this event.";
          socket.emit("socket_error", { message: errMsg });
          if (typeof callback === "function") callback({ error: errMsg });
          return;
        }

        socket.join(`event_${eventId}`);
        console.log(
          `[Socket.io] Socket ${socket.id} joined event_${eventId} (Access: ${access.role})`
        );
        if (typeof callback === "function") {
          callback({ success: true, eventId, role: access.role });
        }
      } catch (err) {
        console.error("[Socket.io] join_event error:", err);
        socket.emit("socket_error", {
          message: "Internal server error joining event room.",
        });
        if (typeof callback === "function") {
          callback({ error: "Internal server error" });
        }
      }
    });

    socket.on("leave_event", (data) => {
      const eventId =
        typeof data === "object" && data !== null ? data.eventId : data;
      if (eventId && typeof eventId === "string" && eventId.length <= 64) {
        socket.leave(`event_${eventId}`);
      }
    });

    // Join Community Channel Room (for live chat & polls)
    socket.on("join_channel", async (data, callback) => {
      try {
        let communityId = null;
        let channelId = null;

        if (typeof data === "object" && data !== null) {
          communityId = data.communityId;
          channelId = data.channelId;
        } else if (typeof data === "string") {
          // Fallback parsing for legacy "communityId_channelId" format
          const underscoreIdx = data.indexOf("_");
          if (underscoreIdx > 0) {
            communityId = data.slice(0, underscoreIdx);
            channelId = data.slice(underscoreIdx + 1);
          } else {
            channelId = data;
          }
        }

        if (!communityId || !channelId) {
          const errMsg =
            "Both communityId and channelId are required to join channel.";
          socket.emit("socket_error", { message: errMsg });
          if (typeof callback === "function") callback({ error: errMsg });
          return;
        }

        const access = await verifyCommunityChannelAccess(
          communityId,
          channelId,
          socket.user
        );

        if (!access.allowed) {
          const errMsg = access.reason || "Unauthorized to join channel.";
          socket.emit("socket_error", { message: errMsg });
          if (typeof callback === "function") callback({ error: errMsg });
          return;
        }

        const roomName = `channel_${communityId}_${channelId}`;
        socket.join(roomName);
        socket.join(`community_${communityId}`);

        console.log(
          `[Socket.io] Socket ${socket.id} (${socket.user?.name}) joined ${roomName}`
        );

        if (typeof callback === "function") {
          callback({ success: true, communityId, channelId, room: roomName });
        }
      } catch (err) {
        console.error("[Socket.io] join_channel error:", err);
        socket.emit("socket_error", {
          message: "Internal server error joining channel.",
        });
        if (typeof callback === "function") {
          callback({ error: "Internal server error" });
        }
      }
    });

    socket.on("leave_channel", (data) => {
      let communityId = null;
      let channelId = null;

      if (typeof data === "object" && data !== null) {
        communityId = data.communityId;
        channelId = data.channelId;
      } else if (typeof data === "string") {
        const underscoreIdx = data.indexOf("_");
        if (underscoreIdx > 0) {
          communityId = data.slice(0, underscoreIdx);
          channelId = data.slice(underscoreIdx + 1);
        } else {
          channelId = data;
        }
      }

      if (communityId && channelId) {
        socket.leave(`channel_${communityId}_${channelId}`);
      }
    });

    // Real-Time Typing Indicators (Scoped to authenticated users and specific channel)
    socket.on("typing", (data) => {
      if (!socket.user || !data?.channelId) return;

      const targetRoom = data.channelId.startsWith("channel_")
        ? data.channelId
        : `channel_${data.channelId}`;

      socket.to(targetRoom).emit("user_typing", {
        channelId: data.channelId,
        user: {
          _id: socket.user._id,
          name: socket.user.name,
        },
      });
    });

    socket.on("stop_typing", (data) => {
      if (!socket.user || !data?.channelId) return;

      const targetRoom = data.channelId.startsWith("channel_")
        ? data.channelId
        : `channel_${data.channelId}`;

      socket.to(targetRoom).emit("user_stop_typing", {
        channelId: data.channelId,
        user: {
          _id: socket.user._id,
          name: socket.user.name,
        },
      });
    });

    // Live Timer Controls (Resource-level authorization: event organizer or administrator)
    socket.on("timer_control", async (data) => {
      if (!socket.user || !["organizer", "admin"].includes(socket.user.role)) {
        return socket.emit("socket_error", {
          message:
            "Unauthorized: Only event organizers or administrators can control the event timer.",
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
          message:
            "Forbidden: You are not authorized to control the timer for this event.",
        });
      }

      socket.to(`event_${data.eventId}`).emit("timer_sync", data);
    });

    // Push Announcements Live (Resource-level authorization: event organizer or administrator)
    socket.on("announcement_push", async (data) => {
      if (!socket.user || !["organizer", "admin"].includes(socket.user.role)) {
        return socket.emit("socket_error", {
          message:
            "Unauthorized: Only event organizers or administrators can broadcast live announcements.",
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
          message:
            "Forbidden: You are not authorized to broadcast announcements for this event.",
        });
      }

      // Sanitize data before broadcast to prevent PII leakage
      const sanitized = {
        ...data,
        author: data.author
          ? {
              _id: data.author._id || socket.user._id,
              name: data.author.name || socket.user.name,
              role: data.author.role || socket.user.role,
            }
          : {
              _id: socket.user._id,
              name: socket.user.name,
              role: socket.user.role,
            },
      };

      socket.to(`event_${data.eventId}`).emit("announcement_live", sanitized);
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

module.exports = {
  initSocket,
  getIO,
  verifyEventOwnership,
  verifyEventAccess,
  verifyCommunityChannelAccess,
};
