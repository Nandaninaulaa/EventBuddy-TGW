const { test, describe } = require("node:test");
const assert = require("node:assert");
const { z } = require("zod");

describe("Security Validation & Privilege Escalation Tests", () => {
  // Replicate the hardened registration schema from auth.js
  const registerSchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters long"),
    email: z.string().email("Invalid email format"),
    phone: z.string().min(6, "Valid mobile number is required"),
    password: z.string().min(8, "Password must be at least 8 characters long")
      .regex(/[A-Z]/, "Password must contain at least 1 uppercase letter")
      .regex(/[0-9]/, "Password must contain at least 1 number")
      .regex(/[^A-Za-z0-9]/, "Password must contain at least 1 special character"),
    role: z.enum(["organizer", "participant"]).default("participant")
  });

  test("Registration schema accepts valid participant registration", () => {
    const validData = {
      name: "Alice Developer",
      email: "alice@example.com",
      phone: "+1234567890",
      password: "SecurePassword123!",
      role: "participant",
    };

    const result = registerSchema.safeParse(validData);
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.data.role, "participant");
  });

  test("Registration schema accepts valid organizer registration", () => {
    const validData = {
      name: "Bob Organizer",
      email: "bob@example.com",
      phone: "+1987654321",
      password: "StrongPassword2026@",
      role: "organizer",
    };

    const result = registerSchema.safeParse(validData);
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.data.role, "organizer");
  });

  test("Registration schema defaults to participant when role is omitted", () => {
    const validData = {
      name: "Carol Default",
      email: "carol@example.com",
      phone: "+1122334455",
      password: "DefaultPass123#",
    };

    const result = registerSchema.safeParse(validData);
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.data.role, "participant");
  });

  test("Registration schema REJECTS self-registration with 'admin' role (Privilege Escalation Prevention)", () => {
    const exploitData = {
      name: "Attacker",
      email: "attacker@example.com",
      phone: "+1999999999",
      password: "ExploitPassword123!",
      role: "admin",
    };

    const result = registerSchema.safeParse(exploitData);
    assert.strictEqual(result.success, false);
    const roleError = result.error.errors.find((e) => e.path.includes("role"));
    assert.ok(roleError);
  });

  test("Registration schema REJECTS self-registration with 'judge' role", () => {
    const exploitData = {
      name: "Attacker Judge",
      email: "judge_fake@example.com",
      phone: "+1999999999",
      password: "ExploitPassword123!",
      role: "judge",
    };

    const result = registerSchema.safeParse(exploitData);
    assert.strictEqual(result.success, false);
    const roleError = result.error.errors.find((e) => e.path.includes("role"));
    assert.ok(roleError);
  });

  test("Registration schema rejects weak passwords", () => {
    // Missing uppercase
    assert.strictEqual(
      registerSchema.safeParse({
        name: "Test",
        email: "t@example.com",
        phone: "+123456",
        password: "lowercase123!",
      }).success,
      false
    );

    // Missing number
    assert.strictEqual(
      registerSchema.safeParse({
        name: "Test",
        email: "t@example.com",
        phone: "+123456",
        password: "NoNumbersHere!",
      }).success,
      false
    );

    // Missing special character
    assert.strictEqual(
      registerSchema.safeParse({
        name: "Test",
        email: "t@example.com",
        phone: "+123456",
        password: "NoSpecialChar123",
      }).success,
      false
    );

    // Too short (< 8 chars)
    assert.strictEqual(
      registerSchema.safeParse({
        name: "Test",
        email: "t@example.com",
        phone: "+123456",
        password: "Short1!",
      }).success,
      false
    );
  });

  test("Admin override logic permits admin even when not the resource owner", () => {
    const ownerId = "507f191e810c19729de860ea";
    const nonOwnerId = "507f191e810c19729de860eb";

    const isAuthorized = (user, resource) => {
      if (user.role === "admin") return true;
      return resource.organizer.toString() === user._id.toString();
    };

    const resource = { organizer: ownerId };

    // Owner as organizer
    assert.strictEqual(isAuthorized({ _id: ownerId, role: "organizer" }, resource), true);

    // Non-owner organizer
    assert.strictEqual(isAuthorized({ _id: nonOwnerId, role: "organizer" }, resource), false);

    // System administrator (non-owner)
    assert.strictEqual(isAuthorized({ _id: nonOwnerId, role: "admin" }, resource), true);
  });
});
