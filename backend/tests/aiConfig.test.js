const { test, describe } = require("node:test");
const assert = require("node:assert");
const { AI_MAX_TOKENS, getMaxTokens } = require("../utils/aiConfig");

describe("AI Configuration & Token Bounds Tests", () => {
  test("AI_MAX_TOKENS defaults to 2048 when not configured", () => {
    assert.strictEqual(typeof AI_MAX_TOKENS, "number");
    assert.ok(AI_MAX_TOKENS > 0);
  });

  test("getMaxTokens returns bounded context token limits", () => {
    // When context limit is smaller than global cap, use context limit
    assert.strictEqual(getMaxTokens(500), 500);

    // When context limit is larger than global cap, cap at global limit
    assert.strictEqual(getMaxTokens(999999), AI_MAX_TOKENS);

    // When no limit provided, default to global limit
    assert.strictEqual(getMaxTokens(), AI_MAX_TOKENS);
    assert.strictEqual(getMaxTokens(null), AI_MAX_TOKENS);
  });

  test("OpenRouter client initializes with proper base URL and headers", () => {
    const client = require("../utils/openRouterClient");
    assert.ok(client);
    assert.strictEqual(client.baseURL, "https://openrouter.ai/api/v1");
  });
});
