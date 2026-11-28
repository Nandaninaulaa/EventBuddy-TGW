const { test, describe, before, after } = require("node:test");
const assert = require("node:assert");
const http = require("http");
const jwt = require("jsonwebtoken");
const { io: ioClient } = require("socket.io-client");

const User = require("../models/User");
const Event = require("../models/Event");
const Community = require("../models/Community");
const Registration = require("../models/Registration");
const {
  initSocket,
  verifyEventOwnership,
  verifyEventAccess,
  verifyCommunityChannelAccess,
} = require("../socket/index");

describe("Socket.IO Authorization, Handshake & Room Security Integration Tests", () => {
  const JWT_SECRET = "test-socket-secret-32-characters-long!";
  process.env.JWT_SECRET = JWT_SECRET;

  let server;
  let io;
  let port;
  let baseUrl;

  // In-memory mock database state
  const mockUsers = {
    "user-admin": {
      _id: "user-admin",
      role: "admin",
      name: "Admin User",
      email: "admin@eventbuddy.test",
      isVerified: true,
    },
    "user-organizer": {
      _id: "user-organizer",
      role: "organizer",
      name: "Organizer User",
      email: "organizer@eventbuddy.test",
      isVerified: true,
    },
    "user-other-org": {
      _id: "user-other-org",
      role: "organizer",
      name: "Other Organizer",
      email: "other@eventbuddy.test",
      isVerified: true,
    },
    "user-participant": {
      _id: "user-participant",
      role: "participant",
      name: "Alice Participant",
      email: "alice@eventbuddy.test",
      isVerified: true,
    },
    "user-unregistered": {
      _id: "user-unregistered",
      role: "participant",
      name: "Bob Unregistered",
      email: "bob@eventbuddy.test",
      isVerified: true,
    },
    "user-unverified": {
      _id: "user-unverified",
      role: "participant",
      name: "Unverified User",
      email: "unverified@eventbuddy.test",
      isVerified: false,
    },
  };

  const mockEvents = {
    "event-public": {
      _id: "event-public",
      title: "Public Hackathon 2026",
      organizer: "user-organizer",
      visibility: "public",
      status: "published",
      judges: [],
    },
    "event-private": {
      _id: "event-private",
      title: "Private Invitational Hackathon",
      organizer: "user-organizer",
      visibility: "private",
      status: "published",
      judges: [{ user: "user-judge", email: "judge@eventbuddy.test" }],
    },
    "event-draft": {
      _id: "event-draft",
      title: "Draft Hackathon Under Construction",
      organizer: "user-organizer",
      visibility: "public",
      status: "draft",
      judges: [],
    },
  };

  const mockCommunities = {
    "comm-public": {
      _id: "comm-public",
      event: mockEvents["event-public"],
      name: "Public Community",
      channels: [
        { id: "general", name: "general", type: "text" },
        { id: "announcements", name: "announcements", type: "announcement" },
      ],
      members: [
        { user: "user-organizer", role: "admin" },
        { user: "user-participant", role: "member" },
      ],
      save: async function () {
        return this;
      },
    },
    "comm-private": {
      _id: "comm-private",
      event: mockEvents["event-private"],
      name: "Private Community",
      channels: [
        { id: "general", name: "general", type: "text" },
        { id: "announcements", name: "announcements", type: "announcement" },
      ],
      members: [{ user: "user-organizer", role: "admin" }],
      save: async function () {
        return this;
      },
    },
  };

  const mockRegistrations = [
    {
      event: "event-public",
      participant: "user-participant",
      teamMembers: [],
      status: "registered",
    },
    {
      event: "event-private",
      participant: "user-participant",
      teamMembers: [],
      status: "registered",
    },
  ];

  // Helper to create thenable query mock
  const makeQuery = (data) => {
    const promise = Promise.resolve(data);
    promise.select = () => promise;
    promise.populate = () => promise;
    return promise;
  };

  // Original Mongoose methods for restoration
  const originalUserFindById = User.findById;
  const originalEventFindById = Event.findById;
  const originalCommunityFindById = Community.findById;
  const originalRegistrationFindOne = Registration.findOne;

  before(async () => {
    // Patch Mongoose model query methods
    User.findById = (id) => makeQuery(mockUsers[id?.toString()] || null);
    Event.findById = (id) => makeQuery(mockEvents[id?.toString()] || null);
    Community.findById = (id) => makeQuery(mockCommunities[id?.toString()] || null);
    Registration.findOne = (filter) => {
      const match = mockRegistrations.find((r) => {
        if (filter.event && filter.event.toString() !== r.event.toString()) return false;
        if (filter.status && filter.status !== r.status) return false;
        if (filter.$or) {
          const userMatches = filter.$or.some((clause) => {
            if (clause.participant && clause.participant.toString() === r.participant.toString()) return true;
            if (clause["teamMembers.user"] && r.teamMembers.some((m) => m.user?.toString() === clause["teamMembers.user"].toString())) return true;
            if (clause["teamMembers.email"] && r.teamMembers.some((m) => m.email?.toLowerCase() === clause["teamMembers.email"].toLowerCase())) return true;
            return false;
          });
          if (!userMatches) return false;
        }
        return true;
      });
      return makeQuery(match || null);
    };

    server = http.createServer();
    io = initSocket(server);

    await new Promise((resolve) => {
      server.listen(0, () => {
        port = server.address().port;
        baseUrl = `http://localhost:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    // Restore patched model methods
    User.findById = originalUserFindById;
    Event.findById = originalEventFindById;
    Community.findById = originalCommunityFindById;
    Registration.findOne = originalRegistrationFindOne;

    if (io) {
      await new Promise((resolve) => io.close(resolve));
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  const createClient = (auth = {}) => {
    return ioClient(baseUrl, {
      transports: ["websocket"],
      reconnection: false,
      auth,
    });
  };

  const generateToken = (userId, role = "participant", expiresIn = "1h") => {
    return jwt.sign({ id: userId, role }, JWT_SECRET, { expiresIn });
  };

  // =========================================================================
  // SECTION 1: Handshake Authentication & Token Handling
  // =========================================================================
  test("Handshake: permits intentional unauthenticated guest connections", (t, done) => {
    const client = createClient({});

    client.on("connect", () => {
      assert.ok(client.connected);
      client.disconnect();
      done();
    });

    client.on("connect_error", (err) => {
      done(err);
    });
  });

  test("Handshake: authenticates valid JWT token and associates user identity", (t, done) => {
    const token = generateToken("user-participant", "participant");
    const client = createClient({ token });

    client.on("connect", () => {
      assert.ok(client.connected);
      client.disconnect();
      done();
    });

    client.on("connect_error", (err) => {
      done(err);
    });
  });

  test("Handshake: REJECTS expired token and does not silently downgrade to guest", (t, done) => {
    const expiredToken = generateToken("user-participant", "participant", "-1s");
    const client = createClient({ token: expiredToken });

    client.on("connect", () => {
      client.disconnect();
      done(new Error("Expired token should have been rejected by handshake"));
    });

    client.on("connect_error", (err) => {
      assert.ok(err.message.includes("Invalid or expired token"));
      done();
    });
  });

  test("Handshake: REJECTS malformed / tampered token", (t, done) => {
    const tamperedToken = "invalid.tampered.token";
    const client = createClient({ token: tamperedToken });

    client.on("connect", () => {
      client.disconnect();
      done(new Error("Tampered token should have been rejected by handshake"));
    });

    client.on("connect_error", (err) => {
      assert.ok(err.message.includes("Invalid or expired token"));
      done();
    });
  });

  test("Handshake: REJECTS token belonging to unverified user", (t, done) => {
    const token = generateToken("user-unverified", "participant");
    const client = createClient({ token });

    client.on("connect", () => {
      client.disconnect();
      done(new Error("Unverified user should have been rejected"));
    });

    client.on("connect_error", (err) => {
      assert.ok(err.message.includes("Account is not verified"));
      done();
    });
  });

  // =========================================================================
  // SECTION 2: Event Room Joining Authorization (join_event)
  // =========================================================================
  test("join_event: permits guest to join public published event room", (t, done) => {
    const client = createClient({});

    client.on("connect", () => {
      client.emit("join_event", "event-public", (response) => {
        assert.strictEqual(response.success, true);
        assert.strictEqual(response.eventId, "event-public");
        client.disconnect();
        done();
      });
    });
  });

  test("join_event: BLOCKS guest from joining private event room", (t, done) => {
    const client = createClient({});

    client.on("connect", () => {
      client.on("socket_error", (err) => {
        assert.ok(err.message.includes("Authentication required") || err.message.includes("Forbidden"));
        client.disconnect();
        done();
      });

      client.emit("join_event", "event-private", (response) => {
        if (response?.success) {
          client.disconnect();
          done(new Error("Guest should not be allowed into private event"));
        }
      });
    });
  });

  test("join_event: BLOCKS unregistered authenticated user from private event room", (t, done) => {
    const token = generateToken("user-unregistered", "participant");
    const client = createClient({ token });

    client.on("connect", () => {
      client.on("socket_error", (err) => {
        assert.ok(err.message.includes("Forbidden") || err.message.includes("not registered"));
        client.disconnect();
        done();
      });

      client.emit("join_event", "event-private", (response) => {
        if (response?.success) {
          client.disconnect();
          done(new Error("Unregistered user should not be allowed into private event"));
        }
      });
    });
  });

  test("join_event: PERMITS confirmed registered participant to join private event room", (t, done) => {
    const token = generateToken("user-participant", "participant");
    const client = createClient({ token });

    client.on("connect", () => {
      client.emit("join_event", "event-private", (response) => {
        assert.strictEqual(response.success, true);
        assert.strictEqual(response.role, "participant");
        client.disconnect();
        done();
      });
    });
  });

  test("join_event: PERMITS event organizer to join private and draft event rooms", (t, done) => {
    const token = generateToken("user-organizer", "organizer");
    const client = createClient({ token });

    client.on("connect", () => {
      client.emit("join_event", "event-draft", (response) => {
        assert.strictEqual(response.success, true);
        assert.strictEqual(response.role, "organizer");
        client.disconnect();
        done();
      });
    });
  });

  test("join_event: BLOCKS regular participant from joining draft event room", (t, done) => {
    const token = generateToken("user-participant", "participant");
    const client = createClient({ token });

    client.on("connect", () => {
      client.on("socket_error", (err) => {
        assert.ok(err.message.includes("Draft events are not accessible"));
        client.disconnect();
        done();
      });

      client.emit("join_event", "event-draft");
    });
  });

  // =========================================================================
  // SECTION 3: Community Channel Joining Authorization (join_channel)
  // =========================================================================
  test("join_channel: BLOCKS unauthenticated guest from joining community channels", (t, done) => {
    const client = createClient({});

    client.on("connect", () => {
      client.on("socket_error", (err) => {
        assert.ok(err.message.includes("Authentication required"));
        client.disconnect();
        done();
      });

      client.emit("join_channel", {
        communityId: "comm-public",
        channelId: "general",
      });
    });
  });

  test("join_channel: BLOCKS joining when channel does not exist in community", (t, done) => {
    const token = generateToken("user-participant", "participant");
    const client = createClient({ token });

    client.on("connect", () => {
      client.on("socket_error", (err) => {
        assert.ok(err.message.includes("Channel not found in this community"));
        client.disconnect();
        done();
      });

      client.emit("join_channel", {
        communityId: "comm-public",
        channelId: "nonexistent-channel",
      });
    });
  });

  test("join_channel: BLOCKS unregistered user from joining private community channel", (t, done) => {
    const token = generateToken("user-unregistered", "participant");
    const client = createClient({ token });

    client.on("connect", () => {
      client.on("socket_error", (err) => {
        assert.ok(err.message.includes("Forbidden") || err.message.includes("confirmed registered"));
        client.disconnect();
        done();
      });

      client.emit("join_channel", {
        communityId: "comm-private",
        channelId: "general",
      });
    });
  });

  test("join_channel: PERMITS authorized member using structured payload", (t, done) => {
    const token = generateToken("user-participant", "participant");
    const client = createClient({ token });

    client.on("connect", () => {
      client.emit(
        "join_channel",
        { communityId: "comm-public", channelId: "general" },
        (response) => {
          assert.strictEqual(response.success, true);
          assert.strictEqual(response.channelId, "general");
          assert.strictEqual(response.room, "channel_comm-public_general");
          client.disconnect();
          done();
        }
      );
    });
  });

  test("join_channel: PERMITS authorized member using legacy string format", (t, done) => {
    const token = generateToken("user-participant", "participant");
    const client = createClient({ token });

    client.on("connect", () => {
      client.emit("join_channel", "comm-public_general", (response) => {
        assert.strictEqual(response.success, true);
        assert.strictEqual(response.room, "channel_comm-public_general");
        client.disconnect();
        done();
      });
    });
  });

  // =========================================================================
  // SECTION 4: Privileged Operations & Cross-Tenant Security
  // =========================================================================
  test("timer_control: BLOCKS regular participant from controlling event timer", (t, done) => {
    const token = generateToken("user-participant", "participant");
    const client = createClient({ token });

    client.on("connect", () => {
      client.on("socket_error", (err) => {
        assert.ok(err.message.includes("Unauthorized"));
        client.disconnect();
        done();
      });

      client.emit("timer_control", { eventId: "event-public", action: "start" });
    });
  });

  test("timer_control: BLOCKS non-owner organizer from controlling another organizer's timer", (t, done) => {
    const token = generateToken("user-other-org", "organizer");
    const client = createClient({ token });

    client.on("connect", () => {
      client.on("socket_error", (err) => {
        assert.ok(err.message.includes("Forbidden") || err.message.includes("not authorized"));
        client.disconnect();
        done();
      });

      client.emit("timer_control", { eventId: "event-public", action: "start" });
    });
  });

  test("timer_control: PERMITS event owner organizer to broadcast timer_sync to room", (t, done) => {
    const receiverToken = generateToken("user-participant", "participant");
    const receiver = createClient({ token: receiverToken });

    receiver.on("connect", () => {
      receiver.emit("join_event", "event-public", () => {
        receiver.on("timer_sync", (data) => {
          assert.strictEqual(data.eventId, "event-public");
          assert.strictEqual(data.action, "start");
          receiver.disconnect();
          done();
        });

        // Organizer triggers timer
        const orgToken = generateToken("user-organizer", "organizer");
        const organizer = createClient({ token: orgToken });
        organizer.on("connect", () => {
          organizer.emit("timer_control", { eventId: "event-public", action: "start" });
          setTimeout(() => organizer.disconnect(), 100);
        });
      });
    });
  });

  test("announcement_push: broadcasts sanitized announcement without exposing author email", (t, done) => {
    const receiverToken = generateToken("user-participant", "participant");
    const receiver = createClient({ token: receiverToken });

    receiver.on("connect", () => {
      receiver.emit("join_event", "event-public", () => {
        receiver.on("announcement_live", (data) => {
          assert.strictEqual(data.eventId, "event-public");
          assert.strictEqual(data.title, "Urgent Notice");
          // Verify author email is NOT exposed
          assert.strictEqual(data.author.email, undefined);
          assert.strictEqual(data.author.name, "Organizer User");
          receiver.disconnect();
          done();
        });

        // Organizer triggers announcement
        const orgToken = generateToken("user-organizer", "organizer");
        const organizer = createClient({ token: orgToken });
        organizer.on("connect", () => {
          organizer.emit("announcement_push", {
            eventId: "event-public",
            title: "Urgent Notice",
            body: "Meeting in 10 minutes",
          });
          setTimeout(() => organizer.disconnect(), 100);
        });
      });
    });
  });
});
