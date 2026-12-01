const express = require("express");
const router = express.Router();
const Round = require("../models/Round");
const Event = require("../models/Event");
const { protect, authorize, optionalAuth } = require("../middlewares/auth");
const { AppError } = require("../utils/errorHandler");
const { verifyEventAccess } = require("../socket");

// @route   GET /api/rounds/event/:eventId
// @desc    Get rounds for an event, enforcing event visibility/status policy and round isPublic access control
router.get("/event/:eventId", optionalAuth, async (req, res, next) => {
  try {
    const rawEventId = req.params.eventId;
    if (typeof rawEventId !== "string" || !rawEventId.trim()) {
      return next(new AppError("Event ID is required.", 400));
    }

    const eventId = rawEventId.trim();
    const access = await verifyEventAccess(eventId, req.user);

    if (!access.allowed) {
      if (access.reason === "Event not found.") {
        return next(new AppError("Event not found.", 404));
      }
      if (access.reason === "Event ID is required.") {
        return next(new AppError("Event ID is required.", 400));
      }
      if (!req.user && access.reason?.startsWith("Unauthorized")) {
        return next(new AppError(access.reason, 401));
      }
      return next(new AppError(access.reason, 403));
    }

    const canViewNonPublicRounds = ["admin", "organizer", "judge"].includes(
      access.role
    );
    const query = canViewNonPublicRounds
      ? { event: eventId }
      : { event: eventId, isPublic: { $ne: false } };

    const rawRounds = await Round.find(query).sort({ order: 1 });
    const rounds = Array.isArray(rawRounds)
      ? rawRounds.filter((r) => canViewNonPublicRounds || r.isPublic !== false)
      : [];

    res.status(200).json({ success: true, rounds });
  } catch (err) {
    next(err);
  }
});

// @route   POST /api/rounds/event/:eventId
// @desc    Create a new round for an event (Organizer only)
router.post(
  "/event/:eventId",
  protect,
  authorize("organizer", "admin"),
  async (req, res, next) => {
    try {
      const event = await Event.findById(req.params.eventId);
      if (!event) return next(new AppError("Event not found.", 404));
      if (req.user.role !== "admin" && event.organizer.toString() !== req.user._id.toString()) {
        return next(new AppError("Not authorized to manage rounds for this event.", 403));
      }

      const { name, description, roundType, order, startDate, endDate, submissionDeadline, maxParticipants, isPublic } = req.body;

      // Auto-assign order if not provided
      const existingRoundCount = await Round.countDocuments({ event: req.params.eventId });
      const roundOrder = order || existingRoundCount + 1;

      const round = await Round.create({
        event: req.params.eventId,
        name,
        description,
        roundType: roundType || "online",
        order: roundOrder,
        startDate,
        endDate,
        submissionDeadline,
        maxParticipants,
        isPublic: isPublic !== undefined ? isPublic : true,
      });

      res.status(201).json({ success: true, round });
    } catch (err) {
      next(err);
    }
  }
);

// @route   PUT /api/rounds/:roundId
// @desc    Update a round (Organizer only)
router.put(
  "/:roundId",
  protect,
  authorize("organizer", "admin"),
  async (req, res, next) => {
    try {
      const round = await Round.findById(req.params.roundId).populate("event", "organizer");
      if (!round) return next(new AppError("Round not found.", 404));
      if (!round.event) return next(new AppError("Event not found.", 404));
      if (req.user.role !== "admin" && round.event.organizer.toString() !== req.user._id.toString()) {
        return next(new AppError("Not authorized to update this round.", 403));
      }

      const allowed = ["name", "description", "roundType", "order", "startDate", "endDate", "status", "submissionDeadline", "maxParticipants", "isPublic"];
      allowed.forEach((field) => {
        if (req.body[field] !== undefined) round[field] = req.body[field];
      });

      await round.save();

      res.status(200).json({ success: true, round });
    } catch (err) {
      next(err);
    }
  }
);

// @route   DELETE /api/rounds/:roundId
// @desc    Delete a round (Organizer only)
router.delete(
  "/:roundId",
  protect,
  authorize("organizer", "admin"),
  async (req, res, next) => {
    try {
      const round = await Round.findById(req.params.roundId).populate("event", "organizer");
      if (!round) return next(new AppError("Round not found.", 404));
      if (!round.event) return next(new AppError("Event not found.", 404));
      if (req.user.role !== "admin" && round.event.organizer.toString() !== req.user._id.toString()) {
        return next(new AppError("Not authorized to delete this round.", 403));
      }

      await round.deleteOne();
      res.status(200).json({ success: true, message: "Round deleted successfully." });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
