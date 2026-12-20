import test from "node:test";
import assert from "node:assert/strict";
import { getRegistrationClosedReason } from "../src/utils/registrationEligibility.js";

const now = new Date("2030-01-01T00:00:00Z");
const published = { status: "published" };
test("only published events accept registration with open dates", () => {
  assert.equal(getRegistrationClosedReason(published, now), null);
  for (const status of ["ongoing", "completed", "cancelled", "draft", "unknown", undefined]) {
    assert.ok(getRegistrationClosedReason({ status }, now));
    assert.ok(getRegistrationClosedReason({ status, registrationStart: "2029-01-01", registrationEnd: "2031-01-01" }, now));
  }
  assert.ok(getRegistrationClosedReason(null, now));
});
test("published registration window matches inclusive backend boundaries", () => {
  assert.equal(getRegistrationClosedReason({ ...published, registrationStart: now, registrationEnd: now }, now), null);
  assert.equal(getRegistrationClosedReason({ ...published, registrationStart: null, registrationEnd: null }, now), null);
  assert.ok(getRegistrationClosedReason({ ...published, registrationStart: "2031-01-01" }, now));
  assert.ok(getRegistrationClosedReason({ ...published, registrationEnd: "2029-01-01" }, now));
});
