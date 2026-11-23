const mongoose = require("mongoose");

const ChannelSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
  },
  name: {
    type: String,
    required: true,
  },
  type: {
    type: String,
    enum: ["text", "announcement"],
    default: "text",
  },
  description: {
    type: String,
    default: "",
  },
  isDefault: {
    type: Boolean,
    default: false,
  },
});

const CommunitySchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      unique: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
    },
    avatar: {
      type: String,
      default: "",
    },
    members: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        role: {
          type: String,
          enum: ["admin", "moderator", "member"],
          default: "member",
        },
        joinedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    channels: {
      type: [ChannelSchema],
      default: [
        { id: "general", name: "general", type: "text", description: "General cohort discussions & networking", isDefault: true },
        { id: "announcements", name: "announcements", type: "announcement", description: "Official broadcasts and schedule alerts", isDefault: true },
        { id: "submissions", name: "submissions", type: "text", description: "Project showcases, feedback and Q&A", isDefault: true },
        { id: "results", name: "results", type: "announcement", description: "Shortlists, judging updates, and final winners", isDefault: true },
      ],
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Community", CommunitySchema);
