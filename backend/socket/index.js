const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Event = require("../models/Event");
const Community = require("../models/Community");
const Registration = require("../models/Registration");
const Submission = require("../models/Submission");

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
 * Validates whether a user (or guest) is authorized to access an event room
 * and determines their eligible announcement delivery audience tiers.
 * - Draft events: strictly restricted to organizers and administrators.
 * - Cancelled events: blocked for public guests; organizers and confirmed attendees can view status.
 * - Private events: strictly require authorization (admin, organizer, judge, or registered participant).
 * - Public events (published/ongoing/completed): public guests and viewers have read-only access.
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

    // Status Rule: Draft events can only be viewed by organizer or admin
    if (event.status === "draft") {
      if (
        user &&
        (user.role === "admin" ||
          (event.organizer &&
            event.organizer.toString() === user._id.toString()))
      ) {
        return {
          allowed: true,
          role: user.role === "admin" ? "admin" : "organizer",
          event,
          audiences: ["all", "registered", "shortlisted"],
        };
      }
      return { allowed: false, reason: "Draft events are not accessible." };
    }

    // Status Rule: Cancelled events are not accessible to public guests
    if (event.status === "cancelled") {
      if (!user) {
        return {
          allowed: false,
          reason: "Cancelled events are not accessible to public guests.",
        };
      }

      // Admin or event organizer access
      if (
        user.role === "admin" ||
        (event.organizer && event.organizer.toString() === user._id.toString())
      ) {
        return {
          allowed: true,
          role: user.role === "admin" ? "admin" : "organizer",
          event,
          audiences: ["all", "registered", "shortlisted"],
        };
      }

      // Check if user has an active/cancellation record
      const registration = await Registration.findOne({
        event: event._id,
        $or: [
          { participant: user._id },
          { "teamMembers.user": user._id },
          { "teamMembers.email": user.email?.toLowerCase() },
        ],
        status: { $in: ["registered", "cancelled"] },
      });

      if (registration) {
        return {
          allowed: true,
          role: "participant",
          event,
          registration,
          audiences: ["all", "registered"],
        };
      }

      return { allowed: false, reason: "This event has been cancelled." };
    }

    // System administrator access
    if (user && user.role === "admin") {
      return {
        allowed: true,
        role: "admin",
        event,
        audiences: ["all", "registered", "shortlisted"],
      };
    }

    // Event organizer access
    if (
      user &&
      event.organizer &&
      event.organizer.toString() === user._id.toString()
    ) {
      return {
        allowed: true,
        role: "organizer",
        event,
        audiences: ["all", "registered", "shortlisted"],
      };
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
      return {
        allowed: true,
        role: "judge",
        event,
        audiences: ["all", "registered", "shortlisted"],
      };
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
        // Check if participant is shortlisted
        const shortlisted = await Submission.findOne({
          event: event._id,
          $and: [
            {
              $or: [
                { participant: user._id },
                { "teamMembers.email": user.email?.toLowerCase() },
              ],
            },
            {
              $or: [
                { shortlistStatus: "shortlisted" },
                { status: { $in: ["shortlisted", "winner"] } },
              ],
            },
          ],
        });

        const audiences = shortlisted
          ? ["all", "registered", "shortlisted"]
          : ["all", "registered"];

        return {
          allowed: true,
          role: "participant",
          event,
          registration,
          isShortlisted: !!shortlisted,
          audiences,
        };
      }
    }

    // Public event access (read-only live timer & public announcements)
    if (event.visibility === "public") {
      return {
        allowed: true,
        role: user ? "viewer" : "guest",
        event,
        isPublicView: true,
        audiences: ["all"],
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
 * 1. Draft check enforced before any member shortcuts.
 * 2. Admin or event organizer access preserved.
 * 3. Assigned judge access preserved.
 * 4. Active, confirmed registration required for all participants.
 *    (Stale community membership records cannot bypass cancelled/waitlisted registration).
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

    // 1. Status Check: Draft events restricted strictly to organizer and administrator
    // MUST be enforced before any membership shortcuts
    if (community.event && community.event.status === "draft") {
      const isOrganizer =
        community.event.organizer &&
        community.event.organizer.toString() === user._id.toString();
      const isAdmin = user.role === "admin";
      if (!isOrganizer && !isAdmin) {
        return {
          allowed: false,
          status: 403,
          reason: "Forbidden: Draft events are not accessible.",
        };
      }
    }

    // 2. Status Check: Cancelled events restricted to administrative review
    if (community.event && community.event.status === "cancelled") {
      const isOrganizer =
        community.event.organizer &&
        community.event.organizer.toString() === user._id.toString();
      const isAdmin = user.role === "admin";
      if (!isOrganizer && !isAdmin) {
        return {
          allowed: false,
          status: 403,
          reason: "Forbidden: This event has been cancelled.",
        };
      }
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

    // 3. Admin override
    if (user.role === "admin") {
      return { allowed: true, community, channelId, role: "admin" };
    }

    // 4. Event organizer override
    if (
      community.event &&
      community.event.organizer &&
      community.event.organizer.toString() === user._id.toString()
    ) {
      return { allowed: true, community, channelId, role: "organizer" };
    }

    // 5. Assigned judge panel override
    const isJudge =
      community.event &&
      community.event.judges &&
      community.event.judges.some(
        (j) =>
          (j.user && j.user.toString() === user._id.toString()) ||
          (user.email &&
            j.email &&
            j.email.toLowerCase() === user.email.toLowerCase())
      );

    if (isJudge) {
      return { allowed: true, community, channelId, role: "moderator" };
    }

    // 6. Active Registration Check: Even if an existing community membership record
    // exists, active confirmed registration is strictly required. Stale membership
    // cannot bypass cancelled or waitlisted registrations.
    const activeRegistration = await Registration.findOne({
      event: community.event._id,
      $or: [
        { participant: user._id },
        { "teamMembers.user": user._id },
        { "teamMembers.email": user.email?.toLowerCase() },
      ],
      status: "registered",
    });

    if (!activeRegistration) {
      return {
        allowed: false,
        status: 403,
        reason:
          "Forbidden: Active confirmed registration is required. Stale or cancelled registrations cannot access community channels.",
      };
    }

    // User is confirmed registered: ensure recorded in members list
    const isMember =
      community.members &&
      community.members.some(
        (m) => m.user && m.user.toString() === user._id.toString()
      );

    if (!isMember) {
      community.members.push({
        user: user._id,
        role: "member",
        joinedAt: new Date(),
      });
      await community.save();
    }

    return { allowed: true, community, channelId, role: "member" };
  } catch (err) {
    console.error("[Socket.io] verifyCommunityChannelAccess error:", err);
    return {
      allowed: false,
      status: 500,
      reason: "Internal error checking community channel access.",
    };
  }
};

/**
 * Real-time socket revocation: Removes a user's active sockets from restricted
 * event and community rooms upon cancellation or loss of eligibility.
 */
const revokeRegistrationAccess = async (eventId, userId) => {
  if (!io || !eventId || !userId) return;

  try {
    const sEventId = eventId.toString();
    const sUserId = userId.toString();

    // Find any community associated with this event to clear channel rooms
    const community = await Community.findOne({ event: sEventId }).select(
      "_id channels"
    );

    for (const socket of io.sockets.sockets.values()) {
      if (
        socket.user &&
        socket.user._id &&
        socket.user._id.toString() === sUserId
      ) {
        // Leave registered and shortlisted rooms
        socket.leave(`event_${sEventId}_registered`);
        socket.leave(`event_${sEventId}_shortlisted`);

        // If event community exists, leave channel rooms and clear authorized channels
        if (community) {
          const commId = community._id.toString();
          socket.leave(`community_${commId}`);
          if (Array.isArray(community.channels)) {
            for (const ch of community.channels) {
              const rName = `channel_${commId}_${ch.id}`;
              socket.leave(rName);
              socket.authorizedChannels?.delete(rName);
            }
          }
        }

        socket.emit("access_revoked", {
          eventId: sEventId,
          reason: "registration_revoked",
        });

        console.log(
          `[Socket.io] Revoked registration access for socket ${socket.id} (User: ${sUserId}) on event ${sEventId}`
        );
      }
    }
  } catch (err) {
    console.error("[Socket.io] revokeRegistrationAccess error:", err);
  }
};

/**
 * Real-time socket revocation: Removes a user's active sockets from shortlisted
 * announcement rooms upon removal or rejection from a shortlist.
 */
const revokeShortlistAccess = (eventId, userId) => {
  if (!io || !eventId || !userId) return;

  try {
    const sEventId = eventId.toString();
    const sUserId = userId.toString();

    for (const socket of io.sockets.sockets.values()) {
      if (
        socket.user &&
        socket.user._id &&
        socket.user._id.toString() === sUserId
      ) {
        socket.leave(`event_${sEventId}_shortlisted`);
        socket.emit("access_revoked", {
          eventId: sEventId,
          reason: "shortlist_revoked",
        });

        console.log(
          `[Socket.io] Revoked shortlist access for socket ${socket.id} (User: ${sUserId}) on event ${sEventId}`
        );
      }
    }
  } catch (err) {
    console.error("[Socket.io] revokeShortlistAccess error:", err);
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
    // Track authorized subscriptions per socket instance for state binding and cleanup
    socket.authorizedChannels = new Set();
    socket.subscribedEvents = new Set();

    console.log(
      `[Socket.io] Client connected: ${socket.id} (Authenticated: ${!!socket.user}, Role: ${socket.user?.role || "guest"})`
    );

    // Join Event Room (Subscribes to live timer and audience-separated announcement tiers)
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

        // Always join general event room for live timers & public broadcasts
        socket.join(`event_${eventId}`);
        socket.subscribedEvents.add(eventId);

        // Audience-separated rooms: public, registered, shortlisted
        const audiences = access.audiences || ["all"];
        if (audiences.includes("all")) {
          socket.join(`event_${eventId}_public`);
        }
        if (audiences.includes("registered")) {
          socket.join(`event_${eventId}_registered`);
        }
        if (audiences.includes("shortlisted")) {
          socket.join(`event_${eventId}_shortlisted`);
        }

        console.log(
          `[Socket.io] Socket ${socket.id} joined event_${eventId} (Audiences: ${audiences.join(",")})`
        );

        if (typeof callback === "function") {
          callback({
            success: true,
            eventId,
            role: access.role,
            audiences,
          });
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
        socket.leave(`event_${eventId}_public`);
        socket.leave(`event_${eventId}_registered`);
        socket.leave(`event_${eventId}_shortlisted`);
        socket.subscribedEvents.delete(eventId);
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

        // Bind verified channel room to socket authorization state
        socket.authorizedChannels.add(roomName);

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
        const roomName = `channel_${communityId}_${channelId}`;
        socket.leave(roomName);
        socket.authorizedChannels.delete(roomName);
      }
    });

    // Real-Time Typing Indicators (Strictly verified against joined channel rooms & server identity)
    socket.on("typing", (data) => {
      if (!socket.user || socket.isGuest) return;
      if (!data || typeof data !== "object") return;

      const rawChannelId =
        typeof data.channelId === "string" ? data.channelId.trim() : "";
      if (!rawChannelId || rawChannelId.length > 128) return;

      const targetRoom = rawChannelId.startsWith("channel_")
        ? rawChannelId
        : `channel_${rawChannelId}`;

      // Server-side verification: user must have joined the channel
      if (
        !socket.authorizedChannels ||
        !socket.authorizedChannels.has(targetRoom)
      ) {
        return socket.emit("socket_error", {
          message:
            "Forbidden: You cannot emit typing indicators to a channel you have not joined.",
        });
      }

      // Broadcast to channel room using authenticated server-side identity (never client-supplied user data)
      socket.to(targetRoom).emit("user_typing", {
        channelId: rawChannelId,
        user: {
          _id: socket.user._id,
          name: socket.user.name,
        },
      });
    });

    socket.on("stop_typing", (data) => {
      if (!socket.user || socket.isGuest) return;
      if (!data || typeof data !== "object") return;

      const rawChannelId =
        typeof data.channelId === "string" ? data.channelId.trim() : "";
      if (!rawChannelId || rawChannelId.length > 128) return;

      const targetRoom = rawChannelId.startsWith("channel_")
        ? rawChannelId
        : `channel_${rawChannelId}`;

      if (
        !socket.authorizedChannels ||
        !socket.authorizedChannels.has(targetRoom)
      ) {
        return;
      }

      socket.to(targetRoom).emit("user_stop_typing", {
        channelId: rawChannelId,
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

    // Push Announcements Live (Resource-level authorization, status checks, audience separation, author spoofing prevention)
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

      // Audience validation: reject unsupported visibleTo values
      if (
        data.visibleTo !== undefined &&
        !["all", "registered", "shortlisted"].includes(data.visibleTo)
      ) {
        return socket.emit("socket_error", {
          message:
            "Invalid audience: visibleTo must be 'all', 'registered', or 'shortlisted'.",
        });
      }

      const isOwner = await verifyEventOwnership(data.eventId, socket.user);
      if (!isOwner) {
        return socket.emit("socket_error", {
          message:
            "Forbidden: You are not authorized to broadcast announcements for this event.",
        });
      }

      const event = await Event.findById(data.eventId).select("status");
      if (!event) {
        return socket.emit("socket_error", { message: "Event not found." });
      }

      if (event.status === "cancelled") {
        return socket.emit("socket_error", {
          message: "Cannot broadcast announcements for a cancelled event.",
        });
      }

      // Prevent author spoofing: bind author strictly to authenticated server-side socket user
      const sanitized = {
        ...data,
        author: {
          _id: socket.user._id,
          name: socket.user.name,
          role: socket.user.role,
        },
      };

      // Direct broadcast to the appropriate audience room tier
      const targetRoom =
        data.visibleTo === "registered"
          ? `event_${data.eventId}_registered`
          : data.visibleTo === "shortlisted"
          ? `event_${data.eventId}_shortlisted`
          : `event_${data.eventId}_public`;

      socket.to(targetRoom).emit("announcement_live", sanitized);
    });

    socket.on("disconnect", () => {
      // Clean up authorized channel subscriptions on disconnect
      if (socket.authorizedChannels) {
        socket.authorizedChannels.clear();
      }
      if (socket.subscribedEvents) {
        socket.subscribedEvents.clear();
      }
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
  revokeRegistrationAccess,
  revokeShortlistAccess,
};
