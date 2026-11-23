const mongoose = require("mongoose");

const formResponseSchema = new mongoose.Schema(
  {
    form: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Form",
      required: [true, "Form reference is required"],
    },
    answers: {
      type: mongoose.Schema.Types.Mixed,
      required: [true, "Answers map is required"],
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    }
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("FormResponse", formResponseSchema);
