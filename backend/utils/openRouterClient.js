const { OpenAI } = require("openai");

const openRouterKey = process.env.OPENROUTER_API_KEY;
const siteUrl = process.env.SITE_URL || "http://localhost:5173";

// Configure standard OpenAI client wrapper pointing to OpenRouter
const openRouterClient = new OpenAI({
  apiKey: openRouterKey || "mock_key_if_not_present",
  baseURL: "https://openrouter.ai/api/v1",
  defaultHeaders: {
    "HTTP-Referer": siteUrl,
    "X-Title": "EventBuddy"
  }
});

module.exports = openRouterClient;
