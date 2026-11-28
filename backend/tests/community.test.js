const { test, describe, before, after } = require("node:test");
const assert = require("node:assert");
const http = require("http");
const express = require("express");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const Event = require("../models/Event");
const Community = require("../models/Community");
const Message = require("../models/Message");
const Poll = require("../models/Poll");
const Registration = require("../models/Registration");

describe("Community HTTP Route Authorization & PII Protection Tests", () => {
  const JWT_SECRET = "test-community-secret-32-chars-long!";
  process.env.JWT_SECRET = JWT_SECRET;

  let app;
  let server;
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
    "user-registered": {
      _id: "user-registered",
      role: "participant",
      name: "Registered Alice",
      email: "alice@eventbuddy.test",
      isVerified: true,
    },
    "user-unregistered": {
      _id: "user-unregistered",
      role: "participant",
      name: "Unregistered Bob",
      email: "bob@eventbuddy.test",
      isVerified: true,
    },
  };

  const mockEvents = {
    "event-101": {
      _id: "event-101",
      title: "Tech Conclave 2026",
      organizer: "user-organizer",
      visibility: "public",
      status: "published",
      bannerUrl: "https://images.unsplash.com/banner.jpg",
      judges: [],
    },
    "event-private-102": {
      _id: "event-private-102",
      title: "Closed Security Summit",
      organizer: "user-organizer",
      visibility: "private",
      status: "published",
      judges: [],
    },
  };

  const mockCommunity = {
    _id: "comm-101",
    event: mockEvents["event-101"],
    name: "Tech Conclave 2026 Community",
    description: "Official collaboration space",
    channels: [
      { id: "general", name: "general", type: "text" },
      { id: "announcements", name: "announcements", type: "announcement" },
    ],
    members: [
      {
        user: mockUsers["user-organizer"],
        role: "admin",
        joinedAt: new Date(),
      },
    ],
    save: async function () {
      return this;
    },
    populate: async function (path, select) {
      return this;
    },
  };

  const mockMessages = [];
  const mockPolls = [];

  const mockRegistrations = [
    {
      event: "event-101",
      participant: "user-registered",
      teamMembers: [],
      status: "registered",
    },
  ];

  const makeQuery = (data) => {
    const promise = Promise.resolve(data);
    promise.select = () => promise;
    promise.populate = () => promise;
    promise.sort = () => promise;
    promise.limit = () => promise;
    return promise;
  };

  const originalUserFindById = User.findById;
  const originalEventFindById = Event.findById;
  const originalCommunityFindById = Community.findById;
  const originalCommunityFindOne = Community.findOne;
  const originalRegistrationFindOne = Registration.findOne;
  const originalMessageFind = Message.find;
  const originalMessageFindById = Message.findById;
  const originalMessageCreate = Message.create;
  const originalPollFind = Poll.find;
  const originalPollFindById = Poll.findById;
  const originalPollCreate = Poll.create;

  before(async () => {
    User.findById = (id) => makeQuery(mockUsers[id?.toString()] || null);
    Event.findById = (id) => makeQuery(mockEvents[id?.toString()] || null);
    Community.findById = (id) => makeQuery(id?.toString() === "comm-101" ? mockCommunity : null);
    Community.findOne = (query) => {
      if (query.event && query.event.toString() === "event-101") {
        return makeQuery(mockCommunity);
      }
      return makeQuery(null);
    };
    Registration.findOne = (filter) => {
      const match = mockRegistrations.find((r) => {
        if (filter.event && filter.event.toString() !== r.event.toString()) return false;
        if (filter.status && filter.status !== r.status) return false;
        if (filter.$or) {
          const userMatches = filter.$or.some((clause) => {
            if (clause.participant && clause.participant.toString() === r.participant.toString()) return true;
            return false;
          });
          if (!userMatches) return false;
        }
        return true;
      });
      return makeQuery(match || null);
    };

    Message.find = () => makeQuery(mockMessages);
    Message.findById = (id) => {
      const msg = mockMessages.find((m) => m._id === id);
      return makeQuery(msg || null);
    };
    Message.create = async (payload) => {
      const doc = {
        _id: `msg-${mockMessages.length + 1}`,
        ...payload,
        reactions: [],
        createdAt: new Date(),
        populate: async function () {
          return this;
        },
        save: async function () {
          return this;
        },
      };
      mockMessages.push(doc);
      return doc;
    };

    Poll.find = () => makeQuery(mockPolls);
    Poll.findById = (id) => {
      const p = mockPolls.find((pol) => pol._id === id);
      return makeQuery(p || null);
    };
    Poll.create = async (payload) => {
      const doc = {
        _id: `poll-${mockPolls.length + 1}`,
        ...payload,
        createdAt: new Date(),
        populate: async function () {
          return this;
        },
        save: async function () {
          return this;
        },
      };
      mockPolls.push(doc);
      return doc;
    };

    app = express();
    app.use(express.json());
    const communityRouter = require("../routes/community");
    app.use("/api/community", communityRouter);

    // Global error handler
    app.use((err, req, res, next) => {
      const status = err.statusCode || 500;
      res.status(status).json({
        success: false,
        message: err.message,
      });
    });

    server = http.createServer(app);
    await new Promise((resolve) => {
      server.listen(0, () => {
        baseUrl = `http://localhost:${server.address().port}`;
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
    Message.find = originalMessageFind;
    Message.findById = originalMessageFindById;
    Message.create = originalMessageCreate;
    Poll.find = originalPollFind;
    Poll.findById = originalPollFindById;
    Poll.create = originalPollCreate;

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  const getAuthHeader = (userId) => {
    const user = mockUsers[userId];
    const token = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, {
      expiresIn: "1h",
    });
    return { Authorization: `Bearer ${token}` };
  };

  // =========================================================================
  // Community Retrieval & Event Authorization
  // =========================================================================
  test("GET /api/community/event/:eventId: BLOCKS unauthenticated requests", async () => {
    const res = await fetch(`${baseUrl}/api/community/event/event-101`);
    assert.strictEqual(res.status, 401);
  });

  test("GET /api/community/event/:eventId: BLOCKS unregistered user without privileges", async () => {
    const res = await fetch(`${baseUrl}/api/community/event/event-101`, {
      headers: getAuthHeader("user-unregistered"),
    });
    assert.strictEqual(res.status, 403);
    const data = await res.json();
    assert.ok(data.message.includes("confirmed registration or organizer privileges"));
  });

  test("GET /api/community/event/:eventId: PERMITS confirmed registered participant", async () => {
    const res = await fetch(`${baseUrl}/api/community/event/event-101`, {
      headers: getAuthHeader("user-registered"),
    });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.community.name, "Tech Conclave 2026 Community");
  });

  test("GET /api/community/event/:eventId: PERMITS event organizer", async () => {
    const res = await fetch(`${baseUrl}/api/community/event/event-101`, {
      headers: getAuthHeader("user-organizer"),
    });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
  });

  // =========================================================================
  // Channel Messages Authorization & Announcement Channel Protection
  // =========================================================================
  test("GET .../messages: BLOCKS unregistered user", async () => {
    const res = await fetch(`${baseUrl}/api/community/comm-101/channel/general/messages`, {
      headers: getAuthHeader("user-unregistered"),
    });
    assert.strictEqual(res.status, 403);
  });

  test("POST .../messages: PERMITS registered member in general channel", async () => {
    const res = await fetch(`${baseUrl}/api/community/comm-101/channel/general/messages`, {
      method: "POST",
      headers: {
        ...getAuthHeader("user-registered"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ content: "Hello cohort participants!" }),
    });
    assert.strictEqual(res.status, 201);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.message.content, "Hello cohort participants!");
  });

  test("POST .../messages: BLOCKS regular participant from posting in announcement channel", async () => {
    const res = await fetch(`${baseUrl}/api/community/comm-101/channel/announcements/messages`, {
      method: "POST",
      headers: {
        ...getAuthHeader("user-registered"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ content: "Unauthorized broadcast attempt" }),
    });
    assert.strictEqual(res.status, 403);
    const data = await res.json();
    assert.ok(data.message.includes("announcement channels"));
  });

  test("POST .../messages: PERMITS event organizer to post in announcement channel", async () => {
    const res = await fetch(`${baseUrl}/api/community/comm-101/channel/announcements/messages`, {
      method: "POST",
      headers: {
        ...getAuthHeader("user-organizer"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ content: "Official schedule update from organizers" }),
    });
    assert.strictEqual(res.status, 201);
    const data = await res.json();
    assert.strictEqual(data.success, true);
  });

  // =========================================================================
  // Polls Authorization
  // =========================================================================
  test("POST .../polls: BLOCKS participant from creating poll in announcement channel", async () => {
    const res = await fetch(`${baseUrl}/api/community/comm-101/channel/announcements/polls`, {
      method: "POST",
      headers: {
        ...getAuthHeader("user-registered"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        question: "Who will win?",
        options: ["Team A", "Team B"],
      }),
    });
    assert.strictEqual(res.status, 403);
  });

  test("POST .../polls: PERMITS registered member in general channel", async () => {
    const res = await fetch(`${baseUrl}/api/community/comm-101/channel/general/polls`, {
      method: "POST",
      headers: {
        ...getAuthHeader("user-registered"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        question: "Preferred framework?",
        options: ["React", "Vue", "Svelte"],
      }),
    });
    assert.strictEqual(res.status, 201);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.poll.question, "Preferred framework?");
  });
});
