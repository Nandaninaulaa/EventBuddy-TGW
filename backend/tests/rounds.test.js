const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const Event = require("../models/Event");
const Round = require("../models/Round");
const Registration = require("../models/Registration");
const Submission = require("../models/Submission");
const screeningQueue = require("../utils/screeningQueue");
const { errorHandler } = require("../utils/errorHandler");

function makeQuery(result) {
  const q = {
    select: () => q,
    populate: () => q,
    sort: () => q,
    limit: () => q,
    skip: () => q,
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
    catch: (reject) => Promise.resolve(result).catch(reject),
  };
  return q;
}

describe("Rounds Authorization & Shortlist Recalculation Tests", () => {
  let server;
  let baseUrl;

  const mockUsers = {
    "u-admin": { _id: "u-admin", role: "admin", email: "admin@eb.test", isVerified: true },
    "u-org": { _id: "u-org", role: "organizer", email: "org@eb.test", isVerified: true },
    "u-other-org": { _id: "u-other-org", role: "organizer", email: "other@eb.test", isVerified: true },
    "u-judge": { _id: "u-judge", role: "participant", email: "judge@eb.test", isVerified: true },
    "u-reg": { _id: "u-reg", role: "participant", email: "reg@eb.test", isVerified: true },
    "u-unreg": { _id: "u-unreg", role: "participant", email: "unreg@eb.test", isVerified: true },
  };

  const mockEvents = {
    "evt-public": {
      _id: "evt-public",
      title: "Public Hack",
      organizer: "u-org",
      visibility: "public",
      status: "published",
      judges: [{ user: "u-judge", email: "judge@eb.test" }],
    },
    "evt-private": {
      _id: "evt-private",
      title: "Private Hack",
      organizer: "u-org",
      visibility: "private",
      status: "published",
      judges: [{ user: "u-judge", email: "judge@eb.test" }],
    },
    "evt-draft": {
      _id: "evt-draft",
      title: "Draft Hack",
      organizer: "u-org",
      visibility: "public",
      status: "draft",
      judges: [{ user: "u-judge", email: "judge@eb.test" }],
    },
    "evt-cancelled": {
      _id: "evt-cancelled",
      title: "Cancelled Hack",
      organizer: "u-org",
      visibility: "public",
      status: "cancelled",
      judges: [{ user: "u-judge", email: "judge@eb.test" }],
    },
  };

  const mockRounds = [
    { _id: "r1", event: "evt-public", name: "Open Round", order: 1, isPublic: true },
    { _id: "r2", event: "evt-public", name: "Secret Finals", order: 2, isPublic: false },
    { _id: "r3", event: "evt-private", name: "Private Public Round", order: 1, isPublic: true },
    { _id: "r4", event: "evt-private", name: "Private Internal Round", order: 2, isPublic: false },
    { _id: "r5", event: "evt-draft", name: "Draft Round", order: 1, isPublic: true },
    { _id: "r6", event: "evt-cancelled", name: "Cancelled Visible Round", order: 1, isPublic: true },
    { _id: "r7", event: "evt-cancelled", name: "Cancelled Secret Round", order: 2, isPublic: false },
  ];

  const mockRegistrations = [
    { _id: "reg-pub", event: "evt-public", participant: "u-reg", status: "registered", teamMembers: [] },
    { _id: "reg-priv", event: "evt-private", participant: "u-reg", status: "registered", teamMembers: [] },
    { _id: "reg-canc", event: "evt-cancelled", participant: "u-reg", status: "registered", teamMembers: [] },
  ];

  let mockSubmissions = [];

  const orig = {
    UserFindById: User.findById,
    EventFindById: Event.findById,
    RoundFind: Round.find,
    RegistrationFindOne: Registration.findOne,
    SubmissionFindOne: Submission.findOne,
    SubmissionFindOneAndUpdate: Submission.findOneAndUpdate,
    SubmissionFind: Submission.find,
    SubmissionUpdateMany: Submission.updateMany,
    Enqueue: screeningQueue.enqueue,
  };

  const signToken = (id) =>
    jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "1h" });

  before(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-key-minimum-32-chars";

    const safeGet = (obj, id) => {
      const k = id?.toString();
      return k && Object.prototype.hasOwnProperty.call(obj, k) ? obj[k] : null;
    };

    User.findById = (id) => makeQuery(safeGet(mockUsers, id));
    Event.findById = (id) => makeQuery(safeGet(mockEvents, id));
    Registration.findOne = (filter) => {
      const found = mockRegistrations.find((r) => {
        if (filter.event && r.event !== filter.event.toString()) return false;
        if (filter.status && r.status !== filter.status) return false;
        if (filter.$or) {
          return filter.$or.some(
            (c) => c.participant && c.participant.toString() === r.participant
          );
        }
        return true;
      });
      return makeQuery(found || null);
    };
    Round.find = (filter) => {
      const rows = mockRounds.filter((r) => {
        if (filter.event && r.event !== filter.event.toString()) return false;
        if (filter.isPublic?.$ne === false && r.isPublic === false) return false;
        return true;
      });
      return makeQuery(rows);
    };
    Submission.findOne = (filter) => {
      const found = mockSubmissions.find(
        (s) =>
          s.event === filter.event?.toString() &&
          (s.shortlistStatus === "shortlisted" ||
            s.status === "shortlisted" ||
            s.status === "winner")
      );
      return makeQuery(found || null);
    };
    Submission.find = (filter) => {
      let rows = mockSubmissions.filter((s) => !filter.event || s.event === filter.event.toString());
      if (filter.$or) {
        rows = rows.filter(
          (s) => s.shortlistStatus === "shortlisted" || s.status === "shortlisted" || s.status === "winner"
        );
      }
      if (filter._id?.$in) {
        const set = new Set(filter._id.$in.map(String));
        rows = rows.filter((s) => set.has(s._id));
      }
      const q = {
        populate: () => q,
        sort: () => {
          rows = [...rows].sort((a, b) => (b.aiScore ?? 0) - (a.aiScore ?? 0));
          return q;
        },
        limit: (n) => {
          rows = rows.slice(0, n);
          return q;
        },
        then: (resolve, reject) => Promise.resolve(rows).then(resolve, reject),
      };
      return q;
    };
    Submission.findOneAndUpdate = async (filter, update) => {
      const found = mockSubmissions.find((s) => {
        if (filter._id && s._id !== filter._id.toString()) return false;
        if (filter.status?.$ne && s.status === filter.status.$ne) return false;
        return true;
      });
      if (!found) return null;
      Object.assign(found, update.$set || {});
      return found;
    };
    Submission.updateMany = async (filter, update) => {
      const inSet = filter._id?.$in ? new Set(filter._id.$in.map(String)) : null;
      for (const s of mockSubmissions) {
        if (filter.event && s.event !== filter.event.toString()) continue;
        if (inSet && !inSet.has(s._id)) continue;
        Object.assign(s, update.$set);
      }
      return { acknowledged: true };
    };
    screeningQueue.enqueue = async () => {};

    const app = express();
    app.use(express.json());
    app.use("/api/rounds", require("../routes/rounds"));
    app.use("/api/submissions", require("../routes/submissions"));
    app.use(errorHandler);

    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, "127.0.0.1", () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    User.findById = orig.UserFindById;
    Event.findById = orig.EventFindById;
    Round.find = orig.RoundFind;
    Registration.findOne = orig.RegistrationFindOne;
    Submission.findOne = orig.SubmissionFindOne;
    Submission.findOneAndUpdate = orig.SubmissionFindOneAndUpdate;
    Submission.find = orig.SubmissionFind;
    Submission.updateMany = orig.SubmissionUpdateMany;
    screeningQueue.enqueue = orig.Enqueue;
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test("GET /api/rounds/event/:eventId returns 404 when parent event does not exist and 401 for malformed or non-Bearer token", async () => {
    const missing = await fetch(`${baseUrl}/api/rounds/event/nonexistent`);
    assert.equal(missing.status, 404);

    for (const authHeader of ["Bearer null", "Bearer undefined", "Basic abc123", "Bearer ", "Bearer not-a-jwt"]) {
      const badToken = await fetch(`${baseUrl}/api/rounds/event/evt-public`, {
        headers: { Authorization: authHeader },
      });
      assert.equal(badToken.status, 401);
    }
  });

  test("GET /api/rounds/event/:eventId filters non-public rounds on public events by role", async () => {
    const guestRes = await fetch(`${baseUrl}/api/rounds/event/evt-public`);
    assert.equal(guestRes.status, 200);
    const guestJson = await guestRes.json();
    assert.deepEqual(
      guestJson.rounds.map((r) => r._id),
      ["r1"]
    );

    const regRes = await fetch(`${baseUrl}/api/rounds/event/evt-public`, {
      headers: { Authorization: `Bearer ${signToken("u-reg")}` },
    });
    assert.equal(regRes.status, 200);
    const regJson = await regRes.json();
    assert.deepEqual(
      regJson.rounds.map((r) => r._id),
      ["r1"]
    );

    for (const staffId of ["u-judge", "u-org", "u-admin"]) {
      const staffRes = await fetch(`${baseUrl}/api/rounds/event/evt-public`, {
        headers: { Authorization: `Bearer ${signToken(staffId)}` },
      });
      assert.equal(staffRes.status, 200);
      const staffJson = await staffRes.json();
      assert.deepEqual(
        staffJson.rounds.map((r) => r._id),
        ["r1", "r2"]
      );
    }
  });

  test("GET /api/rounds/event/:eventId enforces private, draft, and cancelled event policies", async () => {
    // Private event: guest -> 401, unregistered -> 403, confirmed reg -> public rounds only, organizer -> all
    assert.equal((await fetch(`${baseUrl}/api/rounds/event/evt-private`)).status, 401);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/rounds/event/evt-private`, {
          headers: { Authorization: `Bearer ${signToken("u-unreg")}` },
        })
      ).status,
      403
    );
    const privReg = await fetch(`${baseUrl}/api/rounds/event/evt-private`, {
      headers: { Authorization: `Bearer ${signToken("u-reg")}` },
    });
    assert.equal(privReg.status, 200);
    assert.deepEqual((await privReg.json()).rounds.map((r) => r._id), ["r3"]);

    const privOrg = await fetch(`${baseUrl}/api/rounds/event/evt-private`, {
      headers: { Authorization: `Bearer ${signToken("u-org")}` },
    });
    assert.equal(privOrg.status, 200);
    assert.deepEqual((await privOrg.json()).rounds.map((r) => r._id), ["r3", "r4"]);

    // Draft event: guest, reg, judge -> 403; owner & admin -> 200
    assert.equal((await fetch(`${baseUrl}/api/rounds/event/evt-draft`)).status, 403);
    for (const deniedId of ["u-reg", "u-judge", "u-other-org"]) {
      assert.equal(
        (
          await fetch(`${baseUrl}/api/rounds/event/evt-draft`, {
            headers: { Authorization: `Bearer ${signToken(deniedId)}` },
          })
        ).status,
        403
      );
    }
    assert.equal(
      (
        await fetch(`${baseUrl}/api/rounds/event/evt-draft`, {
          headers: { Authorization: `Bearer ${signToken("u-org")}` },
        })
      ).status,
      200
    );

    // Cancelled event: guest & unregistered -> 403; confirmed reg -> public rounds; owner -> all
    assert.equal((await fetch(`${baseUrl}/api/rounds/event/evt-cancelled`)).status, 403);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/rounds/event/evt-cancelled`, {
          headers: { Authorization: `Bearer ${signToken("u-unreg")}` },
        })
      ).status,
      403
    );
    const cancReg = await fetch(`${baseUrl}/api/rounds/event/evt-cancelled`, {
      headers: { Authorization: `Bearer ${signToken("u-reg")}` },
    });
    assert.equal(cancReg.status, 200);
    assert.deepEqual((await cancReg.json()).rounds.map((r) => r._id), ["r6"]);

    const cancOrg = await fetch(`${baseUrl}/api/rounds/event/evt-cancelled`, {
      headers: { Authorization: `Bearer ${signToken("u-org")}` },
    });
    assert.equal(cancOrg.status, 200);
    assert.deepEqual((await cancOrg.json()).rounds.map((r) => r._id), ["r6", "r7"]);
  });

  test("POST /api/submissions/event/:eventId/advance-top enforces ownership, demotes displaced finalists, and revokes socket access", async () => {
    const socketMod = require("../socket");
    const origRevoke = socketMod.revokeShortlistAccessForRecord;
    const revokedIds = [];
    socketMod.revokeShortlistAccessForRecord = async (sub) => {
      revokedIds.push(sub._id);
    };

    mockSubmissions = [
      {
        _id: "sub-old-finalist",
        event: "evt-public",
        participant: "u-reg",
        aiScore: 72,
        status: "shortlisted",
        shortlistStatus: "shortlisted",
      },
      {
        _id: "sub-new-top",
        event: "evt-public",
        participant: "u-unreg",
        aiScore: 95,
        status: "screened",
        shortlistStatus: "pending",
      },
    ];

    try {
      // Non-owner organizer rejected
      const forbiddenRes = await fetch(
        `${baseUrl}/api/submissions/event/evt-public/advance-top`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${signToken("u-other-org")}`,
          },
          body: JSON.stringify({ topN: 1 }),
        }
      );
      assert.equal(forbiddenRes.status, 403);

      // Owner recalculates top 1: sub-new-top promoted, sub-old-finalist demoted cleanly
      const okRes = await fetch(
        `${baseUrl}/api/submissions/event/evt-public/advance-top`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${signToken("u-org")}`,
          },
          body: JSON.stringify({ topN: 1 }),
        }
      );
      assert.equal(okRes.status, 200);

      const newTop = mockSubmissions.find((s) => s._id === "sub-new-top");
      const oldFinalist = mockSubmissions.find((s) => s._id === "sub-old-finalist");
      assert.equal(newTop.status, "shortlisted");
      assert.equal(newTop.shortlistStatus, "shortlisted");
      assert.equal(oldFinalist.status, "screened");
      assert.equal(oldFinalist.shortlistStatus, "pending");
      assert.deepEqual(revokedIds, ["sub-old-finalist"]);
    } finally {
      socketMod.revokeShortlistAccessForRecord = origRevoke;
    }
  });

  test("POST /api/submissions/event/:eventId/batch-screen clears shortlist state before re-screening", async () => {
    const socketMod = require("../socket");
    const origRevoke = socketMod.revokeShortlistAccessForRecord;
    const revokedIds = [];
    socketMod.revokeShortlistAccessForRecord = async (sub) => {
      revokedIds.push(sub._id);
    };

    mockSubmissions = [
      {
        _id: "sub-batch-1",
        event: "evt-public",
        participant: "u-reg",
        status: "shortlisted",
        shortlistStatus: "shortlisted",
        save: async () => {},
      },
    ];

    try {
      const res = await fetch(
        `${baseUrl}/api/submissions/event/evt-public/batch-screen`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${signToken("u-org")}` },
        }
      );
      assert.equal(res.status, 200);
      assert.equal(mockSubmissions[0].status, "screening_pending");
      assert.equal(mockSubmissions[0].shortlistStatus, "pending");
      assert.deepEqual(revokedIds, ["sub-batch-1"]);
    } finally {
      socketMod.revokeShortlistAccessForRecord = origRevoke;
    }
  });
});
