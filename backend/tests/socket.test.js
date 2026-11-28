const { test, describe, before, after } = require("node:test");
const assert = require("node:assert");
const http = require("http");
const jwt = require("jsonwebtoken");
const { io: ioClient } = require("socket.io-client");

const User = require("../models/User");
const Event = require("../models/Event");
const Community = require("../models/Community");
const Registration = require("../models/Registration");
const Submission = require("../models/Submission");
const {
  initSocket,
  verifyEventOwnership,
  verifyEventAccess,
  verifyCommunityChannelAccess,
  revokeRegistrationAccess,
  revokeShortlistAccess,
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
    "user-shortlisted": {
      _id: "user-shortlisted",
      role: "participant",
      name: "Charlie Finalist",
      email: "charlie@eventbuddy.test",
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
    "event-ongoing": {
      _id: "event-ongoing",
      title: "Ongoing Public Expo",
      organizer: "user-organizer",
      visibility: "public",
      status: "ongoing",
      judges: [],
    },
    "event-completed": {
      _id: "event-completed",
      title: "Completed Public Showcase",
      organizer: "user-organizer",
      visibility: "public",
      status: "completed",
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
    "event-cancelled": {
      _id: "event-cancelled",
      title: "Cancelled Tech Conference",
      organizer: "user-organizer",
      visibility: "public",
      status: "cancelled",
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
        { user: "user-shortlisted", role: "member" },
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
      event: "event-public",
      participant: "user-shortlisted",
      teamMembers: [],
      status: "registered",
    },
    {
      event: "event-private",
      participant: "user-participant",
      teamMembers: [],
      status: "registered",
    },
    {
      event: "event-cancelled",
      participant: "user-participant",
      teamMembers: [],
      status: "registered",
    },
  ];

  const mockSubmissions = [
    {
      event: "event-public",
      participant: "user-shortlisted",
      teamMembers: [],
      shortlistStatus: "shortlisted",
      status: "shortlisted",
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
  const originalCommunityFindOne = Community.findOne;
  const originalRegistrationFindOne = Registration.findOne;
  const originalSubmissionFindOne = Submission.findOne;

  before(async () => {
    User.findById = (id) => makeQuery(mockUsers[id?.toString()] || null);
    Event.findById = (id) => makeQuery(mockEvents[id?.toString()] || null);
    Community.findById = (id) => makeQuery(mockCommunities[id?.toString()] || null);
    Community.findOne = (query) => {
      if (query && query.event) {
        const evId = query.event.toString();
        const match = Object.values(mockCommunities).find(
          (c) => c.event && (c.event._id === evId || c.event === evId)
        );
        return makeQuery(match || null);
      }
      return makeQuery(null);
    };
    Registration.findOne = (filter) => {
      const match = mockRegistrations.find((r) => {
        if (filter.event && filter.event.toString() !== r.event.toString()) return false;
        if (filter.status && typeof filter.status === "string" && filter.status !== r.status) return false;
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

    Submission.findOne = (filter) => {
      const match = mockSubmissions.find((s) => {
        if (filter.event && filter.event.toString() !== s.event.toString()) return false;
        if (filter.$and) {
          const participantMatch = filter.$and[0]?.$or?.some(
            (c) => c.participant && c.participant.toString() === s.participant.toString()
          );
          const statusMatch = filter.$and[1]?.$or?.some(
            (c) => c.shortlistStatus === s.shortlistStatus || (c.status && c.status.$in?.includes(s.status))
          );
          return participantMatch && statusMatch;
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
    User.findById = originalUserFindById;
    Event.findById = originalEventFindById;
    Community.findById = originalCommunityFindById;
    Community.findOne = originalCommunityFindOne;
    Registration.findOne = originalRegistrationFindOne;
    Submission.findOne = originalSubmissionFindOne;

    if (io) {
      io.disconnectSockets(true);
      await new Promise((resolve) => io.close(resolve));
    }
    if (server) {
      if (server.closeAllConnections) server.closeAllConnections();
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
  // SECTION 2: Event Room Joining & Status Authorization
  // =========================================================================
  test("join_event: permits guest to join published public event room with audience 'all'", (t, done) => {
    const client = createClient({});

    client.on("connect", () => {
      client.emit("join_event", "event-public", (response) => {
        assert.strictEqual(response.success, true);
        assert.strictEqual(response.eventId, "event-public");
        assert.deepStrictEqual(response.audiences, ["all"]);
        client.disconnect();
        done();
      });
    });
  });

  test("join_event: permits guest to join ongoing and completed public events", (t, done) => {
    const client = createClient({});

    client.on("connect", () => {
      client.emit("join_event", "event-ongoing", (res1) => {
        assert.strictEqual(res1.success, true);
        client.emit("join_event", "event-completed", (res2) => {
          assert.strictEqual(res2.success, true);
          client.disconnect();
          done();
        });
      });
    });
  });

  test("join_event: BLOCKS guest from joining draft event room", (t, done) => {
    const client = createClient({});

    client.on("connect", () => {
      client.on("socket_error", (err) => {
        assert.ok(err.message.includes("Draft events are not accessible"));
        client.disconnect();
        done();
      });

      client.emit("join_event", "event-draft");
    });
  });

  test("join_event: BLOCKS guest from joining cancelled event room", (t, done) => {
    const client = createClient({});

    client.on("connect", () => {
      client.on("socket_error", (err) => {
        assert.ok(err.message.includes("Cancelled events are not accessible"));
        client.disconnect();
        done();
      });

      client.emit("join_event", "event-cancelled");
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

      client.emit("join_event", "event-private");
    });
  });

  test("join_event: PERMITS registered participant and grants 'all' and 'registered' audience tiers", (t, done) => {
    const token = generateToken("user-participant", "participant");
    const client = createClient({ token });

    client.on("connect", () => {
      client.emit("join_event", "event-public", (response) => {
        assert.strictEqual(response.success, true);
        assert.strictEqual(response.role, "participant");
        assert.ok(response.audiences.includes("all"));
        assert.ok(response.audiences.includes("registered"));
        assert.ok(!response.audiences.includes("shortlisted"));
        client.disconnect();
        done();
      });
    });
  });

  test("join_event: PERMITS shortlisted participant and grants 'all', 'registered', and 'shortlisted' tiers", (t, done) => {
    const token = generateToken("user-shortlisted", "participant");
    const client = createClient({ token });

    client.on("connect", () => {
      client.emit("join_event", "event-public", (response) => {
        assert.strictEqual(response.success, true);
        assert.strictEqual(response.role, "participant");
        assert.ok(response.audiences.includes("shortlisted"));
        client.disconnect();
        done();
      });
    });
  });

  test("join_event: PERMITS event organizer to join draft event room", (t, done) => {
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

  // =========================================================================
  // SECTION 3: Announcement Audience Separation over Socket.IO
  // =========================================================================
  test("Announcement Socket Delivery: Public guest receives 'all' announcement", (t, done) => {
    const guestClient = createClient({});

    guestClient.on("connect", () => {
      guestClient.emit("join_event", "event-public", () => {
        guestClient.on("announcement_live", (data) => {
          assert.strictEqual(data.title, "Public Welcome");
          guestClient.disconnect();
          done();
        });

        const orgToken = generateToken("user-organizer", "organizer");
        const organizer = createClient({ token: orgToken });
        organizer.on("connect", () => {
          organizer.emit("announcement_push", {
            eventId: "event-public",
            title: "Public Welcome",
            visibleTo: "all",
          });
          setTimeout(() => organizer.disconnect(), 100);
        });
      });
    });
  });

  test("Announcement Socket Delivery: Public guest DOES NOT receive 'registered' announcement", (t, done) => {
    const guestClient = createClient({});
    let guestReceived = false;

    guestClient.on("connect", () => {
      guestClient.emit("join_event", "event-public", () => {
        guestClient.on("announcement_live", () => {
          guestReceived = true;
        });

        // Registered participant should receive it
        const regToken = generateToken("user-participant", "participant");
        const regClient = createClient({ token: regToken });

        regClient.on("connect", () => {
          regClient.emit("join_event", "event-public", () => {
            regClient.on("announcement_live", (data) => {
              assert.strictEqual(data.title, "Registered Only Announcement");
              setTimeout(() => {
                assert.strictEqual(guestReceived, false);
                guestClient.disconnect();
                regClient.disconnect();
                done();
              }, 150);
            });

            // Organizer broadcasts registered-only announcement
            const orgToken = generateToken("user-organizer", "organizer");
            const organizer = createClient({ token: orgToken });
            organizer.on("connect", () => {
              organizer.emit("announcement_push", {
                eventId: "event-public",
                title: "Registered Only Announcement",
                visibleTo: "registered",
              });
              setTimeout(() => organizer.disconnect(), 100);
            });
          });
        });
      });
    });
  });

  test("Announcement Socket Delivery: Non-shortlisted participant DOES NOT receive 'shortlisted' announcement", (t, done) => {
    const regToken = generateToken("user-participant", "participant");
    const regClient = createClient({ token: regToken });
    let regReceived = false;

    regClient.on("connect", () => {
      regClient.emit("join_event", "event-public", () => {
        regClient.on("announcement_live", () => {
          regReceived = true;
        });

        // Shortlisted client should receive it
        const shortToken = generateToken("user-shortlisted", "participant");
        const shortClient = createClient({ token: shortToken });

        shortClient.on("connect", () => {
          shortClient.emit("join_event", "event-public", () => {
            shortClient.on("announcement_live", (data) => {
              assert.strictEqual(data.title, "Shortlist Finalist Details");
              setTimeout(() => {
                assert.strictEqual(regReceived, false);
                regClient.disconnect();
                shortClient.disconnect();
                done();
              }, 150);
            });

            // Organizer broadcasts shortlisted-only announcement
            const orgToken = generateToken("user-organizer", "organizer");
            const organizer = createClient({ token: orgToken });
            organizer.on("connect", () => {
              organizer.emit("announcement_push", {
                eventId: "event-public",
                title: "Shortlist Finalist Details",
                visibleTo: "shortlisted",
              });
              setTimeout(() => organizer.disconnect(), 100);
            });
          });
        });
      });
    });
  });

  test("Announcement Socket Delivery: Author cannot be spoofed by client payload", (t, done) => {
    const receiverToken = generateToken("user-participant", "participant");
    const receiver = createClient({ token: receiverToken });

    receiver.on("connect", () => {
      receiver.emit("join_event", "event-public", () => {
        receiver.on("announcement_live", (data) => {
          // Verify author is bound to actual organizer identity, not spoofed
          assert.strictEqual(data.author._id, "user-organizer");
          assert.strictEqual(data.author.name, "Organizer User");
          assert.strictEqual(data.author.role, "organizer");
          assert.strictEqual(data.author.email, undefined);
          receiver.disconnect();
          done();
        });

        const orgToken = generateToken("user-organizer", "organizer");
        const organizer = createClient({ token: orgToken });
        organizer.on("connect", () => {
          organizer.emit("announcement_push", {
            eventId: "event-public",
            title: "Testing Anti-Spoofing",
            author: {
              _id: "spoofed-admin-id",
              name: "System Superuser",
              role: "admin",
              email: "admin@fake.test",
            },
            visibleTo: "all",
          });
          setTimeout(() => organizer.disconnect(), 100);
        });
      });
    });
  });

  // =========================================================================
  // SECTION 4: Secure Typing and Stop-Typing Verification
  // =========================================================================
  test("typing: BLOCKS authenticated user from emitting typing to unjoined channel", (t, done) => {
    const token = generateToken("user-participant", "participant");
    const client = createClient({ token });

    client.on("connect", () => {
      client.on("socket_error", (err) => {
        assert.ok(err.message.includes("cannot emit typing indicators to a channel you have not joined"));
        client.disconnect();
        done();
      });

      // Emits typing without calling join_channel first
      client.emit("typing", {
        channelId: "comm-public_general",
      });
    });
  });

  test("typing: PERMITS joined member to emit typing and delivers to other room members", (t, done) => {
    const receiverToken = generateToken("user-shortlisted", "participant");
    const receiver = createClient({ token: receiverToken });

    receiver.on("connect", () => {
      receiver.emit("join_channel", { communityId: "comm-public", channelId: "general" }, () => {
        const senderToken = generateToken("user-participant", "participant");
        const sender = createClient({ token: senderToken });

        receiver.on("user_typing", (data) => {
          assert.strictEqual(data.channelId, "comm-public_general");
          assert.strictEqual(data.user._id, "user-participant");
          assert.strictEqual(data.user.name, "Alice Participant");
          sender.disconnect();
          receiver.disconnect();
          done();
        });

        sender.on("connect", () => {
          sender.emit("join_channel", { communityId: "comm-public", channelId: "general" }, () => {
            sender.emit("typing", {
              channelId: "comm-public_general",
              user: { _id: "spoofed-id", name: "Spoofed Name" },
            });
          });
        });
      });
    });
  });

  test("typing: safely ignores malformed typing payloads", (t, done) => {
    const token = generateToken("user-participant", "participant");
    const client = createClient({ token });

    client.on("connect", () => {
      client.emit("join_channel", { communityId: "comm-public", channelId: "general" }, () => {
        // Send invalid types
        client.emit("typing", null);
        client.emit("typing", 12345);
        client.emit("typing", { channelId: null });
        client.emit("typing", { channelId: "" });
        client.emit("stop_typing", null);
        client.emit("stop_typing", { channelId: 999 });

        setTimeout(() => {
          // If server didn't crash or error, test passes
          assert.ok(client.connected);
          client.disconnect();
          done();
        }, 100);
      });
    });
  });

  test("typing: leaving channel removes typing authorization", (t, done) => {
    const token = generateToken("user-participant", "participant");
    const client = createClient({ token });

    client.on("connect", () => {
      client.emit("join_channel", { communityId: "comm-public", channelId: "general" }, () => {
        // Leave the channel
        client.emit("leave_channel", { communityId: "comm-public", channelId: "general" });

        client.on("socket_error", (err) => {
          assert.ok(err.message.includes("cannot emit typing indicators"));
          client.disconnect();
          done();
        });

        // Now attempt to type
        setTimeout(() => {
          client.emit("typing", { channelId: "comm-public_general" });
        }, 50);
      });
    });
  });

  // =========================================================================
  // SECTION 5: Privileged Operations & Cross-Tenant Security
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

        const orgToken = generateToken("user-organizer", "organizer");
        const organizer = createClient({ token: orgToken });
        organizer.on("connect", () => {
          organizer.emit("timer_control", { eventId: "event-public", action: "start" });
          setTimeout(() => organizer.disconnect(), 100);
        });
      });
    });
  });
  // =========================================================================
  // SECTION 6: Phase 1.2 Revocation & Audience Validation Integration Tests
  // =========================================================================
  test("announcement_push: REJECTS unsupported visibleTo values with socket_error", (t, done) => {
    const orgToken = generateToken("user-organizer", "organizer");
    const client = createClient({ token: orgToken });

    client.on("connect", () => {
      client.on("socket_error", (err) => {
        assert.ok(err.message.includes("Invalid audience"));
        client.disconnect();
        done();
      });

      client.emit("announcement_push", {
        eventId: "event-public",
        title: "Invalid Audience Socket Push",
        visibleTo: "nonexistent_audience",
      });
    });
  });

  test("revokeRegistrationAccess: revokes socket rooms and emits access_revoked", (t, done) => {
    const partToken = generateToken("user-participant", "participant");
    const client = createClient({ token: partToken });

    client.on("connect", () => {
      client.emit("join_event", "event-public", () => {
        // Now listen for access_revoked
        client.on("access_revoked", (payload) => {
          assert.strictEqual(payload.eventId, "event-public");
          assert.strictEqual(payload.reason, "registration_revoked");

          // Verify that client does NOT receive registered announcements after revocation
          let receivedUnintended = false;
          client.on("announcement_live", () => {
            receivedUnintended = true;
          });

          // Organizer broadcasts registered announcement
          const orgToken = generateToken("user-organizer", "organizer");
          const organizer = createClient({ token: orgToken });
          organizer.on("connect", () => {
            organizer.emit("announcement_push", {
              eventId: "event-public",
              title: "Registered Only Announcement",
              body: "Should not reach revoked client",
              visibleTo: "registered",
            });

            setTimeout(() => {
              assert.strictEqual(receivedUnintended, false);
              organizer.disconnect();
              client.disconnect();
              done();
            }, 150);
          });
        });

        // Trigger revocation
        setTimeout(() => {
          revokeRegistrationAccess("event-public", "user-participant");
        }, 50);
      });
    });
  });

  test("revokeShortlistAccess: revokes shortlisted room and emits access_revoked", (t, done) => {
    const shortToken = generateToken("user-shortlisted", "participant");
    const client = createClient({ token: shortToken });

    client.on("connect", () => {
      client.emit("join_event", "event-public", () => {
        client.on("access_revoked", (payload) => {
          assert.strictEqual(payload.eventId, "event-public");
          assert.strictEqual(payload.reason, "shortlist_revoked");

          let receivedUnintended = false;
          client.on("announcement_live", () => {
            receivedUnintended = true;
          });

          const orgToken = generateToken("user-organizer", "organizer");
          const organizer = createClient({ token: orgToken });
          organizer.on("connect", () => {
            organizer.emit("announcement_push", {
              eventId: "event-public",
              title: "Finalist Only Announcement",
              body: "Should not reach revoked finalist",
              visibleTo: "shortlisted",
            });

            setTimeout(() => {
              assert.strictEqual(receivedUnintended, false);
              organizer.disconnect();
              client.disconnect();
              done();
            }, 150);
          });
        });

        setTimeout(() => {
          revokeShortlistAccess("event-public", "user-shortlisted");
        }, 50);
      });
    });
  });
});
