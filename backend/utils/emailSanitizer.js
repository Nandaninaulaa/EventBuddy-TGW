/**
 * HTML escaping and URL sanitization utilities for outbound emails.
 */

const HTML_ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/**
 * Escapes HTML special characters in user-controlled strings before interpolation
 * into email HTML templates.
 */
function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

/**
 * Escapes HTML special characters and converts newlines into `<br>` tags.
 */
function escapeHtmlWithBreaks(value) {
  return escapeHtml(value).replace(/\r?\n/g, "<br>");
}

/**
 * Validates that a URL uses an explicit `http:` or `https:` protocol before
 * placing it into email links or CTAs. Rejects `javascript:`, `data:`,
 * `vbscript:`, relative ambiguity, or control characters.
 */
function sanitizeEmailUrl(rawUrl, fallback = "") {
  const safeFallback =
    typeof fallback === "string" && /^https?:\/\//i.test(fallback.trim())
      ? fallback.trim()
      : "";

  if (typeof rawUrl !== "string") return safeFallback;

  const cleaned = rawUrl.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (!cleaned) return safeFallback;

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return safeFallback;
    }
    return parsed.toString();
  } catch {
    return safeFallback;
  }
}

module.exports = {
  escapeHtml,
  escapeHtmlWithBreaks,
  sanitizeEmailUrl,
};
