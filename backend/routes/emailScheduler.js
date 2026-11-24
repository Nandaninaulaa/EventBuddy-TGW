const express = require("express");
const router = express.Router();
const ScheduledEmail = require("../models/ScheduledEmail");
const Event = require("../models/Event");
const Registration = require("../models/Registration");
const Submission = require("../models/Submission");
const User = require("../models/User");
const { protect, authorize } = require("../middlewares/auth");
const { AppError } = require("../utils/errorHandler");
const { sendMailHelper } = require("../utils/emailService");

/**
 * Resolves the list of recipient emails based on target audience.
 * Returns an array of { email, name } objects.
 */
const resolveRecipients = async (scheduledEmail) => {
  const { targetAudience, customRecipients, event } = scheduledEmail;

  if (targetAudience === "custom") {
    return customRecipients || [];
  }

  if (targetAudience === "all_registered") {
    const registrations = await Registration.find({
      event,
      status: "registered",
    }).populate("participant", "name email");

    return registrations
      .filter((r) => r.participant && r.participant.email)
      .map((r) => ({
        email: r.participant.email,
        name: r.participant.name || "",
      }));
  }

  if (targetAudience === "shortlisted") {
    const submissions = await Submission.find({
      event,
      shortlistStatus: "shortlisted",
    }).populate("participant", "name email");

    return submissions
      .filter((s) => s.participant && s.participant.email)
      .map((s) => ({
        email: s.participant.email,
        name: s.participant.name || "",
      }));
  }

  if (targetAudience === "rejected") {
    const submissions = await Submission.find({
      event,
      shortlistStatus: "rejected",
    }).populate("participant", "name email");

    return submissions
      .filter((s) => s.participant && s.participant.email)
      .map((s) => ({
        email: s.participant.email,
        name: s.participant.name || "",
      }));
  }

  return [];
};

/**
 * Executes the send logic for a scheduled email.
 * Resolves recipients, sends emails, and updates the record.
 */
const executeEmailSend = async (scheduledEmail) => {
  let sentCount = 0;
  let failedCount = 0;
  const errors = [];

  try {
    const recipients = await resolveRecipients(scheduledEmail);

    if (recipients.length === 0) {
      scheduledEmail.status = "sent";
      scheduledEmail.sentAt = new Date();
      scheduledEmail.sentCount = 0;
      scheduledEmail.failedCount = 0;
      scheduledEmail.errorLog = "No recipients found for the selected audience.";
      await scheduledEmail.save();
      return;
    }

    for (const recipient of recipients) {
      try {
        await sendMailHelper({
          to: recipient.email,
          subject: scheduledEmail.subject,
          html: scheduledEmail.htmlContent,
          text: scheduledEmail.subject, // Fallback text
        });
        sentCount++;
      } catch (err) {
        failedCount++;
        errors.push(`${recipient.email}: ${err.message}`);
      }
    }

    scheduledEmail.sentCount = sentCount;
    scheduledEmail.failedCount = failedCount;
    scheduledEmail.sentAt = new Date();
    scheduledEmail.status = failedCount > 0 && sentCount === 0 ? "failed" : "sent";
    scheduledEmail.errorLog = errors.length > 0 ? errors.join("\n") : "";
    await scheduledEmail.save();
  } catch (err) {
    scheduledEmail.status = "failed";
    scheduledEmail.errorLog = err.message;
    await scheduledEmail.save();
  }
};

// @route   POST /api/email-scheduler/event/:eventId
// @desc    Schedule a new email (Organizer only)
router.post(
  "/event/:eventId",
  protect,
  authorize("organizer", "admin"),
  async (req, res, next) => {
    try {
      const event = await Event.findById(req.params.eventId);
      if (!event) {
        return next(new AppError("Event not found.", 404));
      }

      if (req.user.role !== "admin" && event.organizer.toString() !== req.user._id.toString()) {
        return next(new AppError("Not authorized to manage emails for this event.", 403));
      }

      const { subject, htmlContent, targetAudience, customRecipients, scheduledAt } = req.body;

      if (!subject || !htmlContent || !scheduledAt) {
        return next(new AppError("Subject, HTML content, and scheduled date are required.", 400));
      }

      if (targetAudience === "custom" && (!customRecipients || customRecipients.length === 0)) {
        return next(new AppError("Custom recipients are required when target audience is 'custom'.", 400));
      }

      const scheduledEmail = await ScheduledEmail.create({
        event: event._id,
        organizer: req.user._id,
        subject,
        htmlContent,
        targetAudience: targetAudience || "all_registered",
        customRecipients: targetAudience === "custom" ? customRecipients : [],
        scheduledAt: new Date(scheduledAt),
      });

      res.status(201).json({
        success: true,
        message: "Email scheduled successfully!",
        scheduledEmail,
      });
    } catch (err) {
      next(err);
    }
  }
);

// @route   GET /api/email-scheduler/event/:eventId
// @desc    List all scheduled emails for an event (Organizer only)
router.get(
  "/event/:eventId",
  protect,
  authorize("organizer", "admin"),
  async (req, res, next) => {
    try {
      const event = await Event.findById(req.params.eventId);
      if (!event) {
        return next(new AppError("Event not found.", 404));
      }

      if (req.user.role !== "admin" && event.organizer.toString() !== req.user._id.toString()) {
        return next(new AppError("Not authorized to view emails for this event.", 403));
      }

      const scheduledEmails = await ScheduledEmail.find({ event: event._id }).sort({
        createdAt: -1,
      });

      res.status(200).json({
        success: true,
        count: scheduledEmails.length,
        scheduledEmails,
      });
    } catch (err) {
      next(err);
    }
  }
);

// @route   PUT /api/email-scheduler/:id/cancel
// @desc    Cancel a scheduled email (Organizer only)
router.put(
  "/:id/cancel",
  protect,
  authorize("organizer", "admin"),
  async (req, res, next) => {
    try {
      const scheduledEmail = await ScheduledEmail.findById(req.params.id);
      if (!scheduledEmail) {
        return next(new AppError("Scheduled email not found.", 404));
      }

      // Verify ownership via event
      const event = await Event.findById(scheduledEmail.event);
      if (!event || (req.user.role !== "admin" && event.organizer.toString() !== req.user._id.toString())) {
        return next(new AppError("Not authorized to cancel this email.", 403));
      }

      if (scheduledEmail.status !== "scheduled") {
        return next(new AppError(`Cannot cancel an email with status '${scheduledEmail.status}'.`, 400));
      }

      scheduledEmail.status = "cancelled";
      await scheduledEmail.save();

      res.status(200).json({
        success: true,
        message: "Scheduled email cancelled successfully.",
        scheduledEmail,
      });
    } catch (err) {
      next(err);
    }
  }
);

// @route   POST /api/email-scheduler/:id/send-now
// @desc    Send a scheduled email immediately (Organizer only)
router.post(
  "/:id/send-now",
  protect,
  authorize("organizer", "admin"),
  async (req, res, next) => {
    try {
      const scheduledEmail = await ScheduledEmail.findById(req.params.id);
      if (!scheduledEmail) {
        return next(new AppError("Scheduled email not found.", 404));
      }

      // Verify ownership via event
      const event = await Event.findById(scheduledEmail.event);
      if (!event || (req.user.role !== "admin" && event.organizer.toString() !== req.user._id.toString())) {
        return next(new AppError("Not authorized to send this email.", 403));
      }

      if (scheduledEmail.status === "sent") {
        return next(new AppError("This email has already been sent.", 400));
      }

      if (scheduledEmail.status === "cancelled") {
        return next(new AppError("Cannot send a cancelled email.", 400));
      }

      await executeEmailSend(scheduledEmail);

      res.status(200).json({
        success: true,
        message: `Email sent! ${scheduledEmail.sentCount} delivered, ${scheduledEmail.failedCount} failed.`,
        scheduledEmail,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Export the executeEmailSend function for use by the cron runner
router.executeEmailSend = executeEmailSend;

module.exports = router;
