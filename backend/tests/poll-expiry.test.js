const test = require("node:test");
const assert = require("node:assert/strict");
const { serializePoll } = require("../utils/pollStatus");
const now = Date.parse("2030-01-01T00:00:00Z");
for (const [name, expiresAt, isClosed, expected, expired] of [
  ["future", new Date(now + 1), false, false, false],
  ["past", new Date(now - 1), false, true, true],
  ["boundary", new Date(now), false, true, true],
  ["manual", new Date(now + 1), true, true, false],
  ["non-expiring", null, false, false, false],
]) {
  test(name, () => {
    const poll = { expiresAt, isClosed, options: [{ votes: ["user"] }] };
    const result = serializePoll(poll, now);
    assert.equal(result.isClosed, expected);
    assert.equal(result.isExpired, expired);
    assert.deepEqual(result.options, poll.options);
    assert.equal(poll.isClosed, isClosed);
  });
}
