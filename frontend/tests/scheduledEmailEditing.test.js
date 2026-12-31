import { after, test } from "node:test";
import assert from "node:assert/strict";
import {
  getEditLockedReason,
  getEmailChanges,
  parseCustomRecipients,
  toEmailForm,
  toEmailPayload,
} from "../src/utils/scheduledEmailEditing.js";

const originalTZ = process.env.TZ;
after(() => {
  if (originalTZ === undefined) {
    delete process.env.TZ;
  } else {
    process.env.TZ = originalTZ;
  }
});

const savedEmail = {
  _id: "email-1",
  status: "scheduled",
  processingLeaseUntil: null,
  subject: "Kickoff",
  htmlContent: "<p>See you at 10</p>\n",
  targetAudience: "custom",
  customRecipients: [{ email: "ana@example.test", name: "Ana" }, { email: "bo@example.test" }],
  scheduledAt: "2026-12-30T04:30:12.345Z",
};

const asJson = (value) => JSON.parse(JSON.stringify(value));

test("only a scheduled email that no worker holds is editable", () => {
  assert.equal(getEditLockedReason(savedEmail), null);
  for (const status of ["sending", "sent", "failed", "cancelled", "no_recipients", "unknown"]) {
    assert.ok(getEditLockedReason({ ...savedEmail, status }), status);
  }
  assert.ok(getEditLockedReason({ ...savedEmail, processingLeaseUntil: "2026-12-30T04:35:00.000Z" }));
});

test("the form shows the saved email in the browser's time zone", () => {
  process.env.TZ = "Asia/Kolkata";
  assert.deepEqual(toEmailForm(savedEmail), {
    subject: "Kickoff",
    htmlContent: "<p>See you at 10</p>\n",
    targetAudience: "custom",
    customEmails: "ana@example.test, bo@example.test",
    scheduledAt: "2026-12-30T10:00",
  });
  assert.equal(toEmailForm({ ...savedEmail, customRecipients: [null, {}] }).customEmails, "");
});

test("a new email is sent with the picked local time as an exact instant", () => {
  process.env.TZ = "Asia/Kolkata";
  const form = {
    subject: " Kickoff ",
    htmlContent: " <p>Hi</p> ",
    targetAudience: "all_registered",
    customEmails: "left@over.test",
    scheduledAt: "2026-12-30T10:00",
  };
  assert.deepEqual(asJson(toEmailPayload(form)), {
    subject: "Kickoff",
    htmlContent: "<p>Hi</p>",
    targetAudience: "all_registered",
    scheduledAt: "2026-12-30T04:30:00.000Z",
  });
  assert.deepEqual(
    toEmailPayload({ ...form, targetAudience: "custom", customEmails: "a@x.test, ,b@x.test" }).customRecipients,
    parseCustomRecipients("a@x.test,b@x.test")
  );
});

test("an untouched form has nothing to save, even in a repeated daylight-saving hour", () => {
  for (const [timeZone, scheduledAt] of [
    ["Asia/Kolkata", savedEmail.scheduledAt],
    ["America/New_York", "2026-11-01T05:30:00.000Z"],
    ["America/New_York", "2026-11-01T06:30:00.000Z"],
  ]) {
    process.env.TZ = timeZone;
    const email = { ...savedEmail, scheduledAt };
    assert.deepEqual(getEmailChanges(email, toEmailForm(email)), {});
  }
});

test("only edited fields are sent", () => {
  process.env.TZ = "Asia/Kolkata";
  const form = toEmailForm(savedEmail);
  assert.deepEqual(getEmailChanges(savedEmail, { ...form, subject: " Kickoff moved " }), { subject: "Kickoff moved" });
  assert.deepEqual(asJson(getEmailChanges(savedEmail, { ...form, scheduledAt: "2026-12-30T11:15" })), {
    scheduledAt: "2026-12-30T05:45:00.000Z",
  });
});

test("an audience change carries the custom list only when it is used", () => {
  const form = toEmailForm(savedEmail);
  assert.deepEqual(getEmailChanges(savedEmail, { ...form, customEmails: "cy@example.test" }), {
    targetAudience: "custom",
    customRecipients: [{ email: "cy@example.test", name: "" }],
  });
  assert.deepEqual(getEmailChanges(savedEmail, { ...form, targetAudience: "shortlisted" }), {
    targetAudience: "shortlisted",
  });

  const everyone = { ...savedEmail, targetAudience: "all_registered", customRecipients: [] };
  assert.deepEqual(getEmailChanges(everyone, { ...toEmailForm(everyone), customEmails: "typed@then.hidden" }), {});
  assert.deepEqual(
    getEmailChanges(everyone, { ...toEmailForm(everyone), targetAudience: "custom", customEmails: "cy@example.test" }),
    { targetAudience: "custom", customRecipients: [{ email: "cy@example.test", name: "" }] }
  );
});
