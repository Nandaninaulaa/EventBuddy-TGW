import test from "node:test";
import assert from "node:assert/strict";
import { getPollAvailability } from "../src/utils/pollStatus.js";
const now = Date.parse("2030-01-01T00:00:00Z");
test("poll availability and live expiry", () => {
  const poll = { expiresAt: new Date(now + 1).toISOString() };
  assert.equal(getPollAvailability(poll, now), "open");
  assert.equal(getPollAvailability(poll, now + 1), "expired");
  assert.equal(getPollAvailability(poll, now + 2), "expired");
  assert.equal(getPollAvailability({ ...poll, isClosed: true }, now), "closed");
  assert.equal(getPollAvailability({ expiresAt: null }, now), "open");
  assert.equal(getPollAvailability({ isExpired: true }, now), "expired");
});
