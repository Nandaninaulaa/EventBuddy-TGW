const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const {
  getRegistrationSeatCount,
  canFitSeats,
  selectNextEligible,
  planWaitlistPromotion,
  getSeatCountAfterCancellation,
} = require("../utils/waitlistService");

function waitlistedRegistration(id, registrationType, teamSize = 1) {
  return {
    _id: id,
    status: "waitlisted",
    registrationType,
    teamMembers:
      registrationType === "team"
        ? Array.from({ length: teamSize }, (_, index) => ({
            name: "Member " + index,
            email: "member" + index + "@example.com",
            status: "accepted",
          }))
        : [],
  };
}

describe("Waitlist seat accounting", () => {
  test("solo registrations consume exactly one participant seat", () => {
    assert.equal(getRegistrationSeatCount(waitlistedRegistration("solo", "solo")), 1);
  });

  test("team registrations consume one seat per member including their leader", () => {
    assert.equal(
      getRegistrationSeatCount(waitlistedRegistration("team", "team", 4)),
      4
    );
  });

  test("cancelling a team releases all of its seats without a negative count", () => {
    const team = waitlistedRegistration("team", "team", 3);

    assert.equal(getSeatCountAfterCancellation(8, team), 5);
    assert.equal(getSeatCountAfterCancellation(2, team), 0);
  });
});

describe("Waitlist capacity boundaries", () => {
  test("allows a promotion that exactly fills the event", () => {
    assert.equal(canFitSeats(10, 7, 3), true);
  });

  test("rejects a promotion that would exceed event capacity", () => {
    assert.equal(canFitSeats(10, 8, 3), false);
  });

  test("treats an unset or zero participant limit as unlimited", () => {
    assert.equal(canFitSeats(null, 100, 25), true);
    assert.equal(canFitSeats(0, 100, 25), true);
  });
});

describe("FIFO waitlist promotion planning", () => {
  test("promotes eligible entries in FIFO order and skips teams that do not fit", () => {
    const waitlist = [
      waitlistedRegistration("large-team", "team", 4),
      waitlistedRegistration("first-solo", "solo"),
      waitlistedRegistration("small-team", "team", 2),
      waitlistedRegistration("last-solo", "solo"),
    ];

    // Three seats remain. The first team needs four, so the next eligible
    // solo entry is promoted, followed by the two-seat team.
    const plan = planWaitlistPromotion(waitlist, 7, 10);

    assert.deepEqual(
      plan.promoted.map((entry) => entry._id),
      ["first-solo", "small-team"]
    );
    assert.equal(plan.occupiedSeats, 10);
  });

  test("does not promote a later entry when an earlier eligible entry fills capacity", () => {
    const waitlist = [
      waitlistedRegistration("first-team", "team", 3),
      waitlistedRegistration("next-solo", "solo"),
    ];

    const plan = planWaitlistPromotion(waitlist, 2, 5);

    assert.deepEqual(
      plan.promoted.map((entry) => entry._id),
      ["first-team"]
    );
    assert.equal(plan.occupiedSeats, 5);
  });

  test("promotes every entry when capacity is unlimited", () => {
    const waitlist = [
      waitlistedRegistration("team", "team", 5),
      waitlistedRegistration("solo", "solo"),
    ];

    const plan = planWaitlistPromotion(waitlist, 40, null);

    assert.deepEqual(
      plan.promoted.map((entry) => entry._id),
      ["team", "solo"]
    );
    assert.equal(plan.occupiedSeats, 46);
  });

  test("leaves the queue untouched when no entry can fit", () => {
    const waitlist = [
      waitlistedRegistration("team-a", "team", 4),
      waitlistedRegistration("team-b", "team", 3),
    ];

    const plan = planWaitlistPromotion(waitlist, 8, 10);

    assert.deepEqual(plan.promoted, []);
    assert.equal(plan.occupiedSeats, 8);
    assert.equal(
      selectNextEligible(waitlist, 8, 10),
      null
    );
  });

  test("selects the first eligible entry in the supplied FIFO queue", () => {
    const waitlist = [
      waitlistedRegistration("too-large", "team", 5),
      waitlistedRegistration("first-fit", "team", 2),
      waitlistedRegistration("later-fit", "solo"),
    ];

    assert.equal(
      selectNextEligible(waitlist, 3, 5)._id,
      "first-fit"
    );
  });
});
