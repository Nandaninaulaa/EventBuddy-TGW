const cron = require("node-cron");
const ScheduledEmail = require("../models/ScheduledEmail");
const Registration = require("../models/Registration");
const Submission = require("../models/Submission");
const { sendMailHelper } = require("./emailService");

/**
 * Resolves the list of recipient emails based on the targetAudience field.
 */
async function resolveRecipients(scheduledEmail) {
  const { targetAudience, customRecipients, event } = scheduledEmail;

  if (targetAudience === "custom") {
    return customRecipients || [];
  }

  if (targetAudience === "all_registered") {
    const registrations = await Registration.find({ event, status: "registered" })
      .populate("participant", "name email");
    return registrations
      .filter(r => r.participant?.email)
      .map(r => ({ email: r.participant.email, name: r.participant.name || "" }));
  }

  if (targetAudience === "shortlisted") {
    const submissions = await Submission.find({ event, shortlistStatus: "shortlisted" })
      .populate("participant", "name email");
    return submissions
      .filter(s => s.participant?.email)
      .map(s => ({ email: s.participant.email, name: s.participant.name || "" }));
  }

  if (targetAudience === "rejected") {
    const submissions = await Submission.find({ event, shortlistStatus: "rejected" })
      .populate("participant", "name email");
    return submissions
      .filter(s => s.participant?.email)
      .map(s => ({ email: s.participant.email, name: s.participant.name || "" }));
  }

  return [];
}

/**
 * Executes a scheduled email send.
 */
async function executeScheduledEmail(scheduledEmail) {
  console.log(`[Email Cron] Sending scheduled email: "${scheduledEmail.subject}" (ID: ${scheduledEmail._id})`);

  try {
    const recipients = await resolveRecipients(scheduledEmail);

    if (recipients.length === 0) {
      console.warn(`[Email Cron] No recipients found for email ${scheduledEmail._id}. Marking as sent with 0 count.`);
      scheduledEmail.status = "sent";
      scheduledEmail.sentAt = new Date();
      scheduledEmail.sentCount = 0;
      await scheduledEmail.save();
      return;
    }

    let sentCount = 0;
    let failedCount = 0;
    const errors = [];

    for (let idx = 0; idx < recipients.length; idx++) {
      const recipient = recipients[idx];
      try {
        await sendMailHelper({
          to: recipient.email,
          subject: scheduledEmail.subject,
          html: scheduledEmail.htmlContent,
          text: scheduledEmail.htmlContent.replace(/<[^>]*>/g, ""), // strip HTML for plain text
        });
        sentCount++;
      } catch (err) {
        failedCount++;
        const reason = err?.message || "Unknown delivery failure";
        errors.push(`Recipient #${idx + 1}: ${reason}`);
        console.error(`[Email Cron] Failed delivery for email ${scheduledEmail._id} (recipient #${idx + 1}):`, reason);
      }
    }

    scheduledEmail.sentCount = sentCount;
    scheduledEmail.failedCount = failedCount;
    scheduledEmail.sentAt = new Date();
    scheduledEmail.status = failedCount > 0 && sentCount === 0 ? "failed" : "sent";
    if (errors.length > 0) {
      scheduledEmail.errorLog = errors.slice(0, 10).join("\n");
    }
    await scheduledEmail.save();

    console.log(`[Email Cron] Email ${scheduledEmail._id} completed: ${sentCount} sent, ${failedCount} failed.`);
  } catch (err) {
    console.error(`[Email Cron] Fatal error processing email ${scheduledEmail._id}:`, err);
    scheduledEmail.status = "failed";
    scheduledEmail.errorLog = err.message;
    await scheduledEmail.save();
  }
}

// Run every minute
cron.schedule("* * * * *", async () => {
  try {
    const dueEmails = await ScheduledEmail.find({
      status: "scheduled",
      scheduledAt: { $lte: new Date() }
    });

    if (dueEmails.length === 0) return;

    console.log(`[Email Cron] Found ${dueEmails.length} due email(s) to dispatch.`);

    for (const email of dueEmails) {
      await executeScheduledEmail(email);
    }
  } catch (err) {
    console.error("[Email Cron] Error during scheduled run:", err);
  }
});

console.log("[Email Cron] Scheduler started — checking every minute for due emails.");

module.exports = { resolveRecipients, executeScheduledEmail };
