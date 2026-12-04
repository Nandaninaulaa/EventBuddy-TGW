const { test, describe, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const Registration = require("../models/Registration");
const Event = require("../models/Event");
const emailService = require("../utils/emailService");
const registrationsRouter = require("../routes/registrations");
const { getOccupiedParticipantCount, withEventCapacityLock } = registrationsRouter;

describe("Event Participant Capacity & Team Registration Tests (#32)", () => {
  let originals;

  beforeEach(() => {
    originals = {
      regFind: Registration.find,
      regFindOne: Registration.findOne,
      regCreate: Registration.create,
      eventFindById: Event.findById,
      sendConfirm: emailService.sendRegistrationConfirmationEmail,
    };
  });

  afterEach(() => {
    Registration.find = originals.regFind;
    Registration.findOne = originals.regFindOne;
    Registration.create = originals.regCreate;
    Event.findById = originals.eventFindById;
    emailService.sendRegistrationConfirmationEmail = originals.sendConfirm;
  });

  test("getOccupiedParticipantCount counts solo (1) + team (teamMembers.length, leader included) for registered & pending", async () => {
    Registration.find = async (query) => {
      assert.deepEqual(query.status, { $in: ["registered", "pending"] });
      return [
        { participant: "u1", registrationType: "solo", status: "registered", teamMembers: [] },
        {
          participant: "u2",
          registrationType: "team",
          status: "registered",
          teamMembers: [
            { user: "u2", email: "leader1@x.com", status: "accepted" },
            { user: "u3", email: "a@x.com", status: "accepted" },
            { user: "u4", email: "b@x.com", status: "accepted" },
          ],
        },
        {
          participant: "u5",
          registrationType: "team",
          status: "pending",
          teamMembers: [
            { user: "u5", email: "leader2@x.com", status: "accepted" },
            { email: "c@x.com", status: "pending" },
          ],
        },
      ];
    };

    const count = await getOccupiedParticipantCount("event123");
    // 1 (solo) + 3 (team of 3) + 2 (team of 2) = 6
    assert.equal(count, 6);
  });

  test("cancelled registrations do not consume capacity", async () => {
    let capturedQuery = null;
    Registration.find = async (query) => {
      capturedQuery = query;
      return [{ registrationType: "solo", teamMembers: [] }];
    };

    const count = await getOccupiedParticipantCount("event123");
    assert.equal(count, 1);
    assert.ok(!capturedQuery.status.$in.includes("cancelled"));
  });

  test("withEventCapacityLock serializes concurrent registration attempts so capacity is never exceeded", async () => {
    let occupied = 0;
    const maxParticipants = 3;
    const results = [];

    const attemptRegister = (seats) =>
      withEventCapacityLock("event-concurrent", async () => {
        await new Promise((r) => setTimeout(r, 10));
        if (occupied + seats > maxParticipants) {
          results.push("rejected");
          return false;
        }
        occupied += seats;
        results.push("accepted");
        return true;
      });

    await Promise.all([attemptRegister(2), attemptRegister(2)]);

    assert.equal(occupied, 2);
    assert.deepEqual(results.sort(), ["accepted", "rejected"]);
  });
});
