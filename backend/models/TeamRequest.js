const mongoose = require("mongoose");

const teamRequestSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: [true, "Event reference is required"],
    },
    participant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Participant reference is required"],
    },
    skills: {
      type: [String],
      default: [],
    },
    lookingFor: {
      type: [String],
      default: [],
    },
    experience: {
      type: String,
      enum: ["beginner", "intermediate", "advanced", "expert"],
      default: "intermediate",
    },
    bio: {
      type: String,
      default: "",
      maxlength: 500,
    },
    preferredTrack: {
      type: String,
      default: "",
    },
    status: {
      type: String,
      enum: ["seeking", "matched", "withdrawn"],
      default: "seeking",
    },
    matchedWith: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    }
  },
  {
    timestamps: true,
  }
);

// Ensure one request per participant per event
teamRequestSchema.index({ event: 1, participant: 1 }, { unique: true });

module.exports = mongoose.model("TeamRequest", teamRequestSchema);
