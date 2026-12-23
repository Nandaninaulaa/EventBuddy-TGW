const assert = require("node:assert/strict");
const { once } = require("node:events");
const { after, before, beforeEach, describe, test } = require("node:test");
const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const roundRoutes = require("../routes/rounds");
const submissionRoutes = require("../routes/submissions");
const { errorHandler } = require("../utils/errorHandler");
const Event = require("../models/Event");
const Round = require("../models/Round");
const RoundAdvancement = require("../models/RoundAdvancement");
const Submission = require("../models/Submission");
const User = require("../models/User");

const mongoUri = process.env.TEST_MONGO_URI;
const models = [Event, Round, RoundAdvancement, Submission, User];

describe(
  "Round Scoring Progression against Live MongoDB (#282)",
  {
    skip: !mongoUri && "Set TEST_MONGO_URI to a disposable MongoDB instance",
  },
  () => {
    let server;
    let baseUrl;
    let organizer;
    let admin;
    let participant1;
    let participant2;
    let participant3;
    let event;
    const originalSecret = process.env.JWT_SECRET;
    const originalLease = process.env.ROUND_ADVANCEMENT_LEASE_MS;

    function tokenFor(user) {
      return jwt.sign({ id: user._id.toString() }, process.env.JWT_SECRET, {
        expiresIn: "1h",
      });
    }

    async function createUser(name, role) {
      const { insertedId } = await User.collection.insertOne({
        name,
        email: `${name.toLowerCase().replace(/\s+/g, ".")}.${new mongoose.Types.ObjectId()}@eb.test`,
        password: "Password123!",
        role,
        isVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      return { _id: insertedId, name, role };
    }

    async function createSub(overrides) {
      return Submission.create({
        event: event._id,
        projectTitle: "Project",
        projectDescription: "Description",
        fileUrl: "/uploads/test.pdf",
        fileName: "test.pdf",
        fileSize: 1024,
        fileType: "application/pdf",
        ...overrides,
      });
    }

    before(async () => {
      process.env.JWT_SECRET ||= "round-progression-live-mongo-test-secret";
      await mongoose.connect(mongoUri, {
        dbName:
          "round_progression_test_" + new mongoose.Types.ObjectId().toString(),
      });
      await Promise.all(models.map((m) => m.init()));

      const app = express();
      app.use(express.json());
      app.use("/api/rounds", roundRoutes);
      app.use("/api/submissions", submissionRoutes);
      app.use(errorHandler);
      server = app.listen(0, "127.0.0.1");
      await once(server, "listening");
      baseUrl = `http://127.0.0.1:${server.address().port}`;
    });

    beforeEach(async () => {
      delete process.env.ROUND_ADVANCEMENT_LEASE_MS;
      await Promise.all(models.map((m) => m.deleteMany({})));
      organizer = await createUser("Org", "organizer");
      admin = await createUser("Admin", "admin");
      participant1 = await createUser("Part One", "participant");
      participant2 = await createUser("Part Two", "participant");
      participant3 = await createUser("Part Three", "participant");

      const { insertedId: evtId } = await Event.collection.insertOne({
        title: "Live Progression Hack",
        description: "Test event",
        category: "hackathon",
        eventStart: new Date("2026-07-01T09:00:00Z"),
        eventEnd: new Date("2026-07-03T18:00:00Z"),
        organizer: organizer._id,
        status: "published",
        visibility: "public",
        judges: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      event = { _id: evtId };
    });

    after(async () => {
      try {
        if (server) {
          server.closeAllConnections?.();
          await new Promise((resolve, reject) => {
            server.close((err) => (err ? reject(err) : resolve()));
          });
        }
        if (mongoose.connection.readyState === 1) {
          await mongoose.connection.dropDatabase();
        }
      } finally {
        await mongoose.disconnect();
        if (originalSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = originalSecret;
        if (originalLease === undefined) delete process.env.ROUND_ADVANCEMENT_LEASE_MS;
        else process.env.ROUND_ADVANCEMENT_LEASE_MS = originalLease;
      }
    });

    test("enforces RoundAdvancement partial unique index for in_progress while permitting multiple completed/failed audits", async () => {
      const round = await Round.create({
        event: event._id,
        name: "Round 1",
        order: 1,
        status: "completed",
      });

      const firstClaim = await RoundAdvancement.create({
        event: event._id,
        round: round._id,
        roundOrder: 1,
        scoringMode: "elimination",
        autoAdvanceThreshold: 75,
        actor: organizer._id,
        status: "in_progress",
      });

      await assert.rejects(
        () =>
          RoundAdvancement.create({
            event: event._id,
            round: round._id,
            roundOrder: 1,
            scoringMode: "elimination",
            autoAdvanceThreshold: 75,
            actor: organizer._id,
            status: "in_progress",
          }),
        (err) => err && err.code === 11000
      );

      await RoundAdvancement.findByIdAndUpdate(firstClaim._id, {
        $set: { status: "completed", executedAt: new Date() },
      });

      const secondCompleted = await RoundAdvancement.create({
        event: event._id,
        round: round._id,
        roundOrder: 1,
        scoringMode: "elimination",
        autoAdvanceThreshold: 75,
        actor: organizer._id,
        status: "completed",
        executedAt: new Date(),
      });
      assert.equal(secondCompleted.status, "completed");
    });

    test("executes multi-round elimination -> accumulative progression, manual override preservation, and idempotent replay in real MongoDB", async () => {
      const t1 = new Date("2026-07-01T10:00:00Z");
      const t2 = new Date("2026-07-01T12:00:00Z");

      const r1 = await Round.create({
        event: event._id,
        name: "Qualifier",
        order: 1,
        status: "completed",
        scoringMode: "elimination",
        autoAdvanceThreshold: 70,
      });
      const r2 = await Round.create({
        event: event._id,
        name: "Semis",
        order: 2,
        status: "completed",
        scoringMode: "accumulative",
        autoAdvanceThreshold: 75,
      });

      // Round 1 submissions
      await createSub({
        round: r1._id,
        participant: participant1._id,
        status: "screened",
        screeningStatus: "completed",
        aiScore: 70,
        aiProcessedAt: t1,
      });
      const sub1p2 = await createSub({
        round: r1._id,
        participant: participant2._id,
        status: "screened",
        screeningStatus: "completed",
        aiScore: 50,
        aiProcessedAt: t1,
      });

      // Advance Round 1 -> p1 shortlisted, p2 rejected
      const adv1 = await fetch(`${baseUrl}/api/rounds/${r1._id}/advance`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenFor(organizer)}` },
      });
      assert.equal(adv1.status, 200);
      const json1 = await adv1.json();
      assert.equal(json1.qualifiedCount, 1);
      assert.equal(json1.eliminatedCount, 1);

      // Organizer manually overrides sub1p2 via PUT /api/submissions/:id/status AFTER adv1 -> preserved
      const manualRes = await fetch(
        `${baseUrl}/api/submissions/${sub1p2._id}/status`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokenFor(organizer)}`,
          },
          body: JSON.stringify({ status: "shortlisted" }),
        }
      );
      assert.equal(manualRes.status, 200);

      // Round 2 submissions: p1 gets 80 (mean 75), p2 had R1=50 + manual shortlisted & gets R2=90 (mean 70 -> eliminated in R2), p3 skipped R1 -> skipped
      const sub2p1 = await createSub({
        round: r2._id,
        participant: participant1._id,
        status: "screened",
        screeningStatus: "completed",
        aiScore: 80,
        aiProcessedAt: t2,
      });
      const sub2p2 = await createSub({
        round: r2._id,
        participant: participant2._id,
        status: "screened",
        screeningStatus: "completed",
        aiScore: 90,
        aiProcessedAt: t2,
      });
      const sub2p3 = await createSub({
        round: r2._id,
        participant: participant3._id,
        status: "screened",
        screeningStatus: "completed",
        aiScore: 99,
        aiProcessedAt: t2,
      });

      const adv2 = await fetch(`${baseUrl}/api/rounds/${r2._id}/advance`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenFor(admin)}` },
      });
      assert.equal(adv2.status, 200);
      const json2 = await adv2.json();
      assert.equal(json2.qualifiedCount, 1);
      assert.equal(json2.eliminatedCount, 1);
      assert.equal(json2.skippedCount, 1);

      // Verify actual MongoDB documents updated & next-round submissions NOT created
      const persisted2p1 = await Submission.findById(sub2p1._id);
      const persisted2p2 = await Submission.findById(sub2p2._id);
      const persisted2p3 = await Submission.findById(sub2p3._id);
      assert.equal(persisted2p1.status, "shortlisted");
      assert.equal(persisted2p2.status, "rejected");
      assert.equal(persisted2p3.status, "screened");
      assert.equal(await Submission.countDocuments({ event: event._id }), 5);

      // Replay Round 2 -> idempotentReplay: true, still only 1 completed audit for r2
      const replay2 = await fetch(`${baseUrl}/api/rounds/${r2._id}/advance`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenFor(organizer)}` },
      });
      assert.equal(replay2.status, 200);
      const replayJson = await replay2.json();
      assert.equal(replayJson.idempotentReplay, true);
      assert.equal(
        await RoundAdvancement.countDocuments({
          round: r2._id,
          status: "completed",
        }),
        1
      );
    });

    test("recovers stale in_progress claims after crash and blocks active concurrent MongoDB claims with 409", async () => {
      const round = await Round.create({
        event: event._id,
        name: "Recovery Round",
        order: 1,
        status: "completed",
      });
      await createSub({
        round: round._id,
        participant: participant1._id,
        status: "screened",
        screeningStatus: "completed",
        aiScore: 85,
        aiProcessedAt: new Date(),
      });

      // Fresh in_progress claim blocks concurrent server instance with 409
      const freshClaim = await RoundAdvancement.create({
        event: event._id,
        round: round._id,
        roundOrder: 1,
        scoringMode: "elimination",
        autoAdvanceThreshold: 75,
        actor: organizer._id,
        status: "in_progress",
      });

      const blockedRes = await fetch(
        `${baseUrl}/api/rounds/${round._id}/advance`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenFor(organizer)}` },
        }
      );
      assert.equal(blockedRes.status, 409);

      // Age the crashed claim past short lease window -> recovered as failed and retry succeeds
      process.env.ROUND_ADVANCEMENT_LEASE_MS = "10";
      await RoundAdvancement.collection.updateOne(
        { _id: freshClaim._id },
        { $set: { createdAt: new Date(Date.now() - 5000) } }
      );

      const recoveredRes = await fetch(
        `${baseUrl}/api/rounds/${round._id}/advance`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenFor(organizer)}` },
        }
      );
      assert.equal(recoveredRes.status, 200);
      const recoveredClaim = await RoundAdvancement.findById(freshClaim._id);
      assert.equal(recoveredClaim.status, "failed");

      // Invalid roundId returns 400 CastError in real Mongoose
      const invalidIdRes = await fetch(
        `${baseUrl}/api/rounds/not-a-valid-objectid/advance`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenFor(organizer)}` },
        }
      );
      assert.equal(invalidIdRes.status, 400);
    });

    test("serializes simultaneous HTTP POST /advance requests against live MongoDB with 1 success and 409 conflict", async () => {
      const round = await Round.create({
        event: event._id,
        name: "Race Round",
        order: 1,
        status: "completed",
      });
      await createSub({
        round: round._id,
        participant: participant1._id,
        status: "screened",
        screeningStatus: "completed",
        aiScore: 88,
        aiProcessedAt: new Date(),
      });
      await createSub({
        round: round._id,
        participant: participant2._id,
        status: "screened",
        screeningStatus: "completed",
        aiScore: 45,
        aiProcessedAt: new Date(),
      });

      const [resA, resB] = await Promise.all([
        fetch(`${baseUrl}/api/rounds/${round._id}/advance`, {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenFor(organizer)}` },
        }),
        fetch(`${baseUrl}/api/rounds/${round._id}/advance`, {
          method: "POST",
          headers: { Authorization: `Bearer ${tokenFor(admin)}` },
        }),
      ]);

      const statuses = [resA.status, resB.status].sort((a, b) => a - b);
      assert.deepEqual(statuses, [200, 409]);
      assert.equal(
        await RoundAdvancement.countDocuments({
          round: round._id,
          status: "completed",
        }),
        1
      );
      assert.equal(
        await Submission.countDocuments({
          round: round._id,
          status: "shortlisted",
        }),
        1
      );
      assert.equal(
        await Submission.countDocuments({
          round: round._id,
          status: "rejected",
        }),
        1
      );
    });
  }
);
