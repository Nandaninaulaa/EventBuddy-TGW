import test from "node:test";
import assert from "node:assert/strict";
import { acceptSnapshot, remainingSeconds } from "../src/utils/timerSnapshot.js";

const timer = {
  eventId: "e", roundId: "r", revision: 2,
  deadline: new Date(60000).toISOString(), offsetMs: 15000, pausedAt: 5000,
};

test("late snapshots cannot rewind a round or affect a different timer", () => {
  for (const change of [{ revision: 1 }, { eventId: "other" }, { roundId: "other" }]) {
    assert.equal(acceptSnapshot(timer, { ...timer, ...change }, "e", "r"), timer);
  }
  const next = { ...timer, roundId: "new", revision: 0 };
  assert.equal(acceptSnapshot(timer, next, "e", "new"), next);
});

test("paused snapshots freeze even after the deadline and resume without drift", () => {
  assert.equal(remainingSeconds(timer, 120000), 70);
  const resumed = { ...timer, offsetMs: 130000, pausedAt: null };
  assert.equal(remainingSeconds(resumed, 120000), 70);
  assert.equal(remainingSeconds(resumed, 130000), 60);
  assert.equal(remainingSeconds(resumed, 200000), 0);
});
