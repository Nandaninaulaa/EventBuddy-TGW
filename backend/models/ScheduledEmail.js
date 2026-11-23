const mongoose = require("mongoose");

const scheduledEmailSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: [true, "Event reference is required"],
    },
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Organizer reference is required"],
    },
    subject: {
      type: String,
      required: [true, "Email subject is required"],
      trim: true,
    },
    htmlContent: {
      type: String,
      required: [true, "Email HTML content is required"],
    },
    targetAudience: {
      type: String,
      enum: ["all_registered", "shortlisted", "rejected", "custom"],
      default: "all_registered",
    },
    customRecipients: [
      {
        email: { type: String, trim: true, lowercase: true },
        name: { type: String, trim: true },
      },
    ],
    scheduledAt: {
      type: Date,
      required: [true, "Scheduled date/time is required"],
    },
    status: {
      type: String,
      enum: ["scheduled", "sent", "failed", "cancelled"],
      default: "scheduled",
    },
    sentAt: {
      type: Date,
      default: null,
    },
    sentCount: {
      type: Number,
      default: 0,
    },
    failedCount: {
      type: Number,
      default: 0,
    },
    errorLog: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

// Index for the cron job to efficiently query due emails
scheduledEmailSchema.index({ status: 1, scheduledAt: 1 });

module.exports = mongoose.model("ScheduledEmail", scheduledEmailSchema);
