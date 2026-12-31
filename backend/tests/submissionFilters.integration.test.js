const assert = require("node:assert/strict");
const { once } = require("node:events");
const { after, before, describe, test } = require("node:test");
const { randomUUID } = require("node:crypto");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const submissionRoutes = require("../routes/submissions");
const { errorHandler } = require("../utils/errorHandler");
const Event = require("../models/Event");
const Round = require("../models/Round");
const Submission = require("../models/Submission");
const Track = require("../models/Track");
const User = require("../models/User");

const mongoUri = process.env.TEST_MONGO_URI;

describe("Round and track filters of event submissions against MongoDB (#323)", {
  skip: !mongoUri && "Set TEST_MONGO_URI to a test MongoDB server",
}, () => {
  let server;
  let baseUrl;
  let organizer;
  let event;
  let otherEvent;
  const rounds = {};
  const tracks = {};
  const originalSecret = process.env.JWT_SECRET;

  before(async () => {
    process.env.JWT_SECRET ||= "submission-filters-integration-test-secret";
    // MongoDB database names are limited to 63 characters; the UUID adds 36.
    await mongoose.connect(mongoUri, { dbName: `submission_filters_${randomUUID()}` });
    await Promise.all([Event, Round, Submission, Track, User].map((model) => model.init()));

    const app = express();
    // The extended parser turns roundId[$ne]=x into an object, so the route has to reject it itself.
    app.set("query parser", "extended");
    app.use("/api/submissions", submissionRoutes);
    app.use(errorHandler);
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    baseUrl = "http://127.0.0.1:" + server.address().port;

    organizer = await insertUser("organizer");
    [event, otherEvent] = await Event.create(["Main event", "Other event"].map((title) => ({
      organizer,
      title,
      description: title,
      eventStart: new Date("2099-01-01"),
      eventEnd: new Date("2099-01-02"),
      status: "published",
    })));
    [rounds.qualifier, rounds.finals, rounds.foreign] = await Round.create([
      { event: event._id, name: "Qualifier", order: 1 },
      { event: event._id, name: "Finals", order: 2 },
      { event: otherEvent._id, name: "Foreign round", order: 1 },
    ]);
    [tracks.ai, tracks.fintech, tracks.foreign] = await Track.create([
      { event: event._id, name: "AI" },
      { event: event._id, name: "Fintech" },
      { event: otherEvent._id, name: "Foreign track" },
    ]);

    // Listed newest first, which is the order the API returns them in.
    await insertSubmissions([
      { title: "A", round: rounds.qualifier, track: tracks.ai, status: "submitted" },
      { title: "B", round: rounds.qualifier, track: tracks.fintech, status: "shortlisted" },
      { title: "C", round: rounds.qualifier, track: tracks.ai, status: "rejected" },
      { title: "D", round: rounds.qualifier, status: "submitted" },
      { title: "E", round: rounds.finals, track: tracks.ai, status: "winner" },
      { title: "F", track: tracks.ai, status: "under_review" },
      { title: "G", status: "submitted" },
      { title: "Foreign", event: otherEvent, round: rounds.foreign, track: tracks.foreign, status: "submitted" },
    ]);
  });

  after(async () => {
    try {
      if (server) await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
      if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
      if (originalSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = originalSecret;
    }
  });

  async function insertUser(role) {
    const { insertedId } = await User.collection.insertOne({
      name: role,
      email: `${randomUUID()}@example.test`,
      role,
      isVerified: true,
    });
    return insertedId;
  }

  function insertSubmissions(rows) {
    const newest = Date.now();
    return Submission.create(rows.map((row, index) => ({
      event: (row.event || event)._id,
      participant: new mongoose.Types.ObjectId(),
      round: row.round?._id ?? null,
      track: row.track?._id ?? null,
      projectTitle: row.title,
      projectDescription: "Filter test",
      fileUrl: "uploads/filter-test.pdf",
      fileName: "filter-test.pdf",
      fileSize: 10,
      fileType: "pdf",
      status: row.status,
      submittedAt: new Date(newest - index * 60000),
    })));
  }

  async function list(query, { user = organizer, eventId = event._id } = {}) {
    const token = jwt.sign({ id: String(user) }, process.env.JWT_SECRET);
    const search = typeof query === "string" ? query : new URLSearchParams(query);
    const response = await fetch(`${baseUrl}/api/submissions/event/${eventId}?${search}`, {
      headers: { Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(10000),
    });
    return { status: response.status, body: await response.json() };
  }

  const titles = ({ body }) => body.submissions.map((submission) => submission.projectTitle).join("");

  for (const [name, query, expected] of [
    ["a round", () => ({ roundId: rounds.qualifier._id }), "ABCD"],
    ["a track", () => ({ trackId: tracks.ai._id }), "ACEF"],
    ["a round and a track together", () => ({ roundId: rounds.qualifier._id, trackId: tracks.ai._id }), "AC"],
    ["a round and a track without a match", () => ({ roundId: rounds.finals._id, trackId: tracks.fintech._id }), ""],
    ["empty filters", () => ({ roundId: "", trackId: "" }), "ABCDEFG"],
    ["no filters", () => ({}), "ABCDEFG"],
  ]) {
    test(`lists and counts the submissions for ${name}`, async () => {
      const result = await list(query());

      assert.equal(result.status, 200, JSON.stringify(result.body));
      assert.equal(titles(result), expected);
      assert.equal(result.body.totalCount, expected.length);
      assert.equal(result.body.totalPages, expected ? 1 : 0);
    });
  }

  test("pages through the filtered submissions only", async () => {
    const query = { roundId: rounds.qualifier._id, limit: 3 };
    const first = await list({ ...query, page: 1 });
    const second = await list({ ...query, page: 2 });

    assert.equal(titles(first), "ABC");
    assert.equal(titles(second), "D");
    for (const [index, { body }] of [first, second].entries()) {
      assert.equal(body.currentPage, index + 1);
      assert.equal(body.totalPages, 2);
      assert.equal(body.totalCount, 4);
    }
  });

  test("a filtered page keeps every status, the workspace narrows the loaded rows by status itself", async () => {
    const { body } = await list({ roundId: rounds.qualifier._id });

    assert.deepEqual(body.submissions.map((row) => row.status), ["submitted", "shortlisted", "rejected", "submitted"]);
  });

  test("rows carry the round and track names", async () => {
    const { body } = await list({});

    assert.deepEqual(
      body.submissions.map((row) => [row.projectTitle, row.round?.name, row.track?.name]),
      [
        ["A", "Qualifier", "AI"],
        ["B", "Qualifier", "Fintech"],
        ["C", "Qualifier", "AI"],
        ["D", "Qualifier", undefined],
        ["E", "Finals", "AI"],
        ["F", undefined, "AI"],
        ["G", undefined, undefined],
      ]
    );
    assert.deepEqual(body.submissions[0].round, { _id: String(rounds.qualifier._id), name: "Qualifier" });
    assert.deepEqual(body.submissions[0].track, { _id: String(tracks.ai._id), name: "AI" });
  });

  test("a deleted round leaves its submissions listed but is no longer a valid filter", async (t) => {
    const deleted = await Round.create({ event: event._id, name: "Dropped", order: 3 });
    const [submission] = await insertSubmissions([{ title: "X", round: deleted, status: "submitted" }]);
    t.after(() => submission.deleteOne());
    assert.equal(titles(await list({ roundId: deleted._id })), "X");
    await deleted.deleteOne();

    const { body } = await list({});
    assert.equal(body.submissions.find((row) => row.projectTitle === "X").round, null);
    assert.equal((await list({ roundId: deleted._id })).status, 400);
  });

  for (const [param, model, records] of [["roundId", "round", rounds], ["trackId", "track", tracks]]) {
    test(`rejects a ${model} that does not belong to the event`, async () => {
      const foreignId = records.foreign._id;
      assert.equal(titles(await list({ [param]: foreignId }, { eventId: otherEvent._id })), "Foreign");

      for (const value of [foreignId, new mongoose.Types.ObjectId(), "not-an-id"]) {
        const { status, body } = await list({ roundId: rounds.qualifier._id, trackId: tracks.ai._id, [param]: value });
        assert.equal(status, 400, `${param}=${value}`);
        assert.equal(body.message, `Invalid ${model} for this event.`);
        assert.equal(body.submissions, undefined);
      }
    });

    test(`rejects operators and repeated values in ${param} before any query runs`, async (t) => {
      const id = Object.values(records)[0]._id;
      const spies = [Round, Track].map((Model) => t.mock.method(Model, "exists"));
      spies.push(t.mock.method(Submission, "find"), t.mock.method(Submission, "countDocuments"));

      for (const query of [`${param}[$ne]=${id}`, `${param}[$in][]=${id}`, `${param}[]=${id}`, `${param}=${id}&${param}=${id}`]) {
        const { status, body } = await list(query);
        assert.equal(status, 400, query);
        assert.equal(body.message, `Invalid ${model} for this event.`);
      }
      assert.deepEqual(spies.map((spy) => spy.mock.callCount()), [0, 0, 0, 0]);
    });
  }

  test("checks access to the event before looking at the filters", async (t) => {
    const roundLookup = t.mock.method(Round, "exists");
    const otherOrganizer = await insertUser("organizer");
    const participant = await insertUser("participant");

    for (const user of [otherOrganizer, participant]) {
      for (const roundId of [rounds.qualifier._id, rounds.foreign._id, "not-an-id"]) {
        assert.equal((await list({ roundId }, { user })).status, 403);
      }
    }
    assert.equal(roundLookup.mock.callCount(), 0);

    const admin = await insertUser("admin");
    assert.equal(titles(await list({ roundId: rounds.finals._id }, { user: admin })), "E");
  });
});
