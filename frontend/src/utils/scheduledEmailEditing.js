import { formatLocalDateTime } from "./eventDateInputs.js";

export const EMPTY_EMAIL_FORM = {
  subject: "",
  htmlContent: "",
  targetAudience: "all_registered",
  customEmails: "",
  scheduledAt: "",
};

const EDIT_LOCKED_REASONS = {
  sending: "Being sent, too late to edit",
  sent: "Already sent, cannot be edited",
  failed: "Sending was attempted, cannot be edited",
  cancelled: "Cancelled, cannot be edited",
  no_recipients: "Already processed, cannot be edited",
};

// Keep aligned with editScheduledEmail in backend/utils/scheduledEmailDispatcher.js.
export function getEditLockedReason(email) {
  if (email.status === "scheduled" && !email.processingLeaseUntil) return null;
  return EDIT_LOCKED_REASONS[email.status] || EDIT_LOCKED_REASONS.sending;
}

export function parseCustomRecipients(text) {
  return text
    .split(",")
    .map((e) => e.trim())
    .filter((e) => e.length > 0)
    .map((email) => ({ email, name: "" }));
}

export function toEmailForm(email) {
  return {
    subject: email.subject,
    htmlContent: email.htmlContent,
    targetAudience: email.targetAudience,
    customEmails: (email.customRecipients || [])
      .map((recipient) => recipient?.email)
      .filter(Boolean)
      .join(", "),
    scheduledAt: formatLocalDateTime(email.scheduledAt),
  };
}

export function toEmailPayload(form) {
  const payload = {
    subject: form.subject.trim(),
    htmlContent: form.htmlContent.trim(),
    targetAudience: form.targetAudience,
    // A datetime-local value has no zone. Resolve it here, not in the server's zone.
    scheduledAt: new Date(form.scheduledAt),
  };
  if (form.targetAudience === "custom") {
    payload.customRecipients = parseCustomRecipients(form.customEmails);
  }
  return payload;
}

// Untouched fields stay out of the request. The input shows only minutes, so sending
// an untouched time back would drop its seconds and could move it at a DST change.
export function getEmailChanges(email, form) {
  const saved = toEmailForm(email);
  const payload = toEmailPayload(form);
  const changes = {};
  for (const field of ["subject", "htmlContent", "scheduledAt"]) {
    if (form[field] !== saved[field]) changes[field] = payload[field];
  }
  const isCustom = form.targetAudience === "custom";
  if (form.targetAudience !== saved.targetAudience || (isCustom && form.customEmails !== saved.customEmails)) {
    changes.targetAudience = payload.targetAudience;
    if (isCustom) changes.customRecipients = payload.customRecipients;
  }
  return changes;
}
