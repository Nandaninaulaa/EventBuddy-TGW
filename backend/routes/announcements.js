const express = require("express");
const router = express.Router();
const Announcement = require("../models/Announcement");
const Event = require("../models/Event");
const Registration = require("../models/Registration");
const { protect, authorize } = require("../middlewares/auth");
const { AppError } = require("../utils/errorHandler");
const { sendMailHelper } = require("../utils/emailService");

// @route   GET /api/announcements/event/:eventId
// @desc    Get all announcements for an event (public for now, filtered by visibility)
router.get("/event/:eventId", async (req, res, next) => {
  try {
    const announcements = await Announcement.find({ event: req.params.eventId })
      .populate("author", "name avatar role")
      .sort({ isPinned: -1, createdAt: -1 });

    res.status(200).json({ success: true, announcements });
  } catch (err) {
    next(err);
  }
});

// @route   POST /api/announcements/event/:eventId
// @desc    Create an announcement for an event (Organizer only)
router.post(
  "/event/:eventId",
  protect,
  authorize("organizer", "admin"),
  async (req, res, next) => {
    try {
      const event = await Event.findById(req.params.eventId).populate("organizer", "name email");
      if (!event) return next(new AppError("Event not found.", 404));
      if (req.user.role !== "admin" && event.organizer._id.toString() !== req.user._id.toString()) {
        return next(new AppError("Not authorized to post announcements for this event.", 403));
      }

      const { title, body, priority, isPinned, visibleTo, sendEmail } = req.body;
      if (!title?.trim()) return next(new AppError("Announcement title is required.", 400));
      if (!body?.trim()) return next(new AppError("Announcement body is required.", 400));

      const announcement = await Announcement.create({
        event: req.params.eventId,
        author: req.user._id,
        title: title.trim(),
        body: body.trim(),
        priority: priority || "normal",
        isPinned: !!isPinned,
        visibleTo: visibleTo || "registered",
      });

      // Optionally send email to registered participants
      if (sendEmail) {
        try {
          const registrations = await Registration.find({
            event: req.params.eventId,
            status: "registered",
          }).populate("participant", "name email");

          const emailPromises = registrations.map(reg =>
            sendMailHelper({
              to: reg.participant.email,
              subject: `[${event.title}] ${title}`,
              text: `Hello ${reg.participant.name},\n\n${body}\n\n— ${event.title} Organizer Team`,
              html: `<p>Hello <strong>${reg.participant.name}</strong>,</p><p>${body.replace(/\n/g, "<br>")}</p><p>— <em>${event.title} Organizer Team</em></p>`
            }).catch(console.error)
          );
          await Promise.all(emailPromises);
        } catch (emailErr) {
          console.error("[Announcements] Email broadcast error:", emailErr);
        }
      }

      await announcement.populate("author", "name avatar role");

      // Emit via socket if available
      try {
        const { getIO } = require("../socket");
        const io = getIO();
        if (io) {
          io.to(`event_${req.params.eventId}`).emit("announcement_live", announcement);
        }
      } catch (sErr) {
        console.error("Socket emit announcement error:", sErr);
      }

      res.status(201).json({ success: true, announcement });
    } catch (err) {
      next(err);
    }
  }
);

// @route   POST /api/announcements/live-push
// @desc    Quick push announcement to live event banner
router.post(
  "/live-push",
  protect,
  authorize("organizer", "admin"),
  async (req, res, next) => {
    try {
      const { eventId, title, body, priority, sendEmail } = req.body;
      if (!eventId) return next(new AppError("Event ID is required.", 400));
      if (!title?.trim()) return next(new AppError("Title is required.", 400));

      const event = await Event.findById(eventId);
      if (!event) return next(new AppError("Event not found.", 404));

      const announcement = await Announcement.create({
        event: eventId,
        author: req.user._id,
        title: title.trim(),
        body: (body || title).trim(),
        priority: priority || "urgent",
        isPinned: true,
        visibleTo: "all",
      });

      await announcement.populate("author", "name avatar role");

      try {
        const { getIO } = require("../socket");
        const io = getIO();
        if (io) {
          io.to(`event_${eventId}`).emit("announcement_live", announcement);
        }
      } catch (sErr) {
        console.error("Socket push error:", sErr);
      }

      res.status(201).json({ success: true, announcement });
    } catch (err) {
      next(err);
    }
  }
);

// @route   PUT /api/announcements/:id
// @desc    Update an announcement (Organizer/author only)
router.put("/:id", protect, authorize("organizer", "admin"), async (req, res, next) => {
  try {
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement) return next(new AppError("Announcement not found.", 404));
    if (req.user.role !== "admin" && announcement.author.toString() !== req.user._id.toString()) {
      return next(new AppError("Not authorized to update this announcement.", 403));
    }

    const { title, body, priority, isPinned, visibleTo } = req.body;
    if (title !== undefined) announcement.title = title.trim();
    if (body !== undefined) announcement.body = body.trim();
    if (priority !== undefined) announcement.priority = priority;
    if (isPinned !== undefined) announcement.isPinned = isPinned;
    if (visibleTo !== undefined) announcement.visibleTo = visibleTo;

    await announcement.save();
    res.status(200).json({ success: true, announcement });
  } catch (err) {
    next(err);
  }
});

// @route   DELETE /api/announcements/:id
// @desc    Delete an announcement (Organizer/author only)
router.delete("/:id", protect, authorize("organizer", "admin"), async (req, res, next) => {
  try {
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement) return next(new AppError("Announcement not found.", 404));
    if (req.user.role !== "admin" && announcement.author.toString() !== req.user._id.toString()) {
      return next(new AppError("Not authorized to delete this announcement.", 403));
    }

    await announcement.deleteOne();
    res.status(200).json({ success: true, message: "Announcement deleted." });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
