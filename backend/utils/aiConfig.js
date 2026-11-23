/**
 * Centralized AI configuration.
 * All OpenRouter/AI calls must use AI_MAX_TOKENS from this module.
 * Set AI_MAX_TOKENS in backend/.env to control globally.
 */
const AI_MAX_TOKENS = parseInt(process.env.AI_MAX_TOKENS, 10) || 2048;

/**
 * Returns token cap for a specific context, bounded by the global cap.
 * @param {number} contextLimit - Optional per-call maximum
 */
const getMaxTokens = (contextLimit = null) => {
  if (contextLimit && contextLimit < AI_MAX_TOKENS) return contextLimit;
  return AI_MAX_TOKENS;
};

module.exports = { AI_MAX_TOKENS, getMaxTokens };
