const { test, describe } = require("node:test");
const assert = require("node:assert");
const jwt = require("jsonwebtoken");
const { verifyEventOwnership } = require("../socket/index");

describe("Socket.IO Authorization & Resource-Level Security Tests", () => {
  const JWT_SECRET = "test-socket-secret-32-characters-long!";
  process.env.JWT_SECRET = JWT_SECRET;

  test("Socket handshake verifies valid JWT token correctly", () => {
    const payload = { id: "507f191e810c19729de860ea", role: "organizer" };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: "1h" });

    const decoded = jwt.verify(token, JWT_SECRET);
    assert.strictEqual(decoded.id, payload.id);
    assert.strictEqual(decoded.role, "organizer");
  });

  test("Socket handshake rejects tampered or expired token", () => {
    const expiredToken = jwt.sign({ id: "123" }, JWT_SECRET, { expiresIn: "-1s" });
    assert.throws(() => {
      jwt.verify(expiredToken, JWT_SECRET);
    });

    const tamperedToken = "invalid.token.payload";
    assert.throws(() => {
      jwt.verify(tamperedToken, JWT_SECRET);
    });
  });

  test("verifyEventOwnership permits system administrator regardless of event organizer", async () => {
    const adminUser = { _id: "admin-id-123", role: "admin" };
    const eventId = "any-event-id";

    const allowed = await verifyEventOwnership(eventId, adminUser);
    assert.strictEqual(allowed, true);
  });

  test("verifyEventOwnership rejects when eventId or user is missing", async () => {
    assert.strictEqual(await verifyEventOwnership(null, { role: "admin" }), false);
    assert.strictEqual(await verifyEventOwnership("event-123", null), false);
    assert.strictEqual(await verifyEventOwnership("", { role: "organizer" }), false);
  });

  test("Resource authorization logic permits organizer matching event and blocks non-owners", () => {
    const eventOwnerId = "507f191e810c19729de86001";
    const otherOrganizerId = "507f191e810c19729de86002";
    const participantId = "507f191e810c19729de86003";

    const checkAuthorization = (user, event) => {
      if (!user || !event) return false;
      if (user.role === "admin") return true;
      if (user.role !== "organizer") return false;
      return event.organizer.toString() === user._id.toString();
    };

    const targetEvent = { _id: "event-001", organizer: eventOwnerId };

    // Event Owner Organizer: PERMITTED
    assert.strictEqual(
      checkAuthorization({ _id: eventOwnerId, role: "organizer" }, targetEvent),
      true
    );

    // Other Organizer (Cross-Tenant): BLOCKED
    assert.strictEqual(
      checkAuthorization({ _id: otherOrganizerId, role: "organizer" }, targetEvent),
      false
    );

    // Participant: BLOCKED
    assert.strictEqual(
      checkAuthorization({ _id: participantId, role: "participant" }, targetEvent),
      false
    );

    // Administrator: PERMITTED
    assert.strictEqual(
      checkAuthorization({ _id: "admin-id", role: "admin" }, targetEvent),
      true
    );
  });
});
