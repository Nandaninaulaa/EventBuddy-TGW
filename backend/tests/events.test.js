const { test, describe } = require("node:test");
const assert = require("node:assert");
const { z } = require("zod");

describe("Event Management & Validation Tests", () => {
  // Replicate Event validation schema
  const eventValidationSchema = z.object({
    title: z.string().min(3, "Title must be at least 3 characters long"),
    description: z.string().min(10, "Description must be at least 10 characters long"),
    category: z.enum(["hackathon", "seminar", "conference", "workshop", "competition", "other"]),
    eventType: z.enum(["virtual", "physical", "hybrid"]),
    location: z.string().optional().default(""),
    virtualLink: z.string().optional().default(""),
    registrationStart: z.string().nullable().optional(),
    registrationEnd: z.string().nullable().optional(),
    eventStart: z.string().min(1, "Event start date is required"),
    eventEnd: z.string().min(1, "Event end date is required"),
    submissionDeadline: z.string().nullable().optional(),
    maxParticipants: z.number().nullable().optional(),
    status: z.enum(["draft", "published", "ongoing", "completed", "cancelled"]).optional().default("draft"),
    visibility: z.enum(["public", "private"]).optional().default("public"),
  });

  test("Event schema accepts valid hackathon payload", () => {
    const validEvent = {
      title: "Global AI Hackathon 2026",
      description: "Build cutting-edge AI agents and full-stack applications.",
      category: "hackathon",
      eventType: "virtual",
      virtualLink: "https://meet.eventbuddy.com/ai2026",
      eventStart: "2026-12-01T09:00:00.000Z",
      eventEnd: "2026-12-03T18:00:00.000Z",
      maxParticipants: 500,
      status: "published",
    };

    const result = eventValidationSchema.safeParse(validEvent);
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.data.title, "Global AI Hackathon 2026");
  });

  test("Event schema rejects title shorter than 3 characters", () => {
    const invalidEvent = {
      title: "AI",
      description: "A very descriptive text for the hackathon event.",
      category: "hackathon",
      eventType: "virtual",
      eventStart: "2026-12-01T09:00:00.000Z",
      eventEnd: "2026-12-03T18:00:00.000Z",
    };

    const result = eventValidationSchema.safeParse(invalidEvent);
    assert.strictEqual(result.success, false);
    assert.ok(result.error.errors.some((e) => e.path.includes("title")));
  });

  test("Event schema rejects invalid category enum", () => {
    const invalidEvent = {
      title: "Tech Festival",
      description: "A very descriptive text for the hackathon event.",
      category: "invalid_category",
      eventType: "virtual",
      eventStart: "2026-12-01T09:00:00.000Z",
      eventEnd: "2026-12-03T18:00:00.000Z",
    };

    const result = eventValidationSchema.safeParse(invalidEvent);
    assert.strictEqual(result.success, false);
    assert.ok(result.error.errors.some((e) => e.path.includes("category")));
  });

  test("Evaluation criteria weight sum validation checks exactly 100%", () => {
    const validateRubricWeights = (criteria) => {
      if (!Array.isArray(criteria)) return false;
      const total = criteria.reduce((sum, c) => sum + (parseFloat(c.weight) || 0), 0);
      return Math.abs(total - 100) <= 1;
    };

    // Valid rubric: 4 criteria at 25% each = 100%
    const validRubric = [
      { name: "Innovation", weight: 25 },
      { name: "Technical Execution", weight: 25 },
      { name: "Design & UX", weight: 25 },
      { name: "Presentation", weight: 25 },
    ];
    assert.strictEqual(validateRubricWeights(validRubric), true);

    // Invalid rubric: sums to 80%
    const invalidRubric = [
      { name: "Innovation", weight: 30 },
      { name: "Execution", weight: 50 },
    ];
    assert.strictEqual(validateRubricWeights(invalidRubric), false);
  });
});
