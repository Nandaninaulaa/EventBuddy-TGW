const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const Announcement = require("../models/Announcement");
const Event = require("../models/Event");
const Registration = require("../models/Registration");
const Submission = require("../models/Submission");
const User = require("../models/User");
const { protect, authorize } = require("../middlewares/auth");
const { AppError } = require("../utils/errorHandler");
const { sendMailHelper } = require("../utils/emailService");
const { verifyEventOwnership } = require("../socket");

/**
 * Optional authentication middleware:
 * If an Authorization Bearer token is provided, decodes and populates req.user.
 * If no token is provided, gracefully continues with req.user = null (guest).
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const rawToken = authHeader.slice(7).trim();
      if (
        rawToken &&
        rawToken !== "null" &&
        rawToken !== "undefined" &&
        process.env.JWT_SECRET
      ) {
        try {
          const decoded = jwt.verify(rawToken, process.env.JWT_SECRET);
          if (decoded && decoded.id) {
            const user = await User.findById(decoded.id).select(
              "_id role name email isVerified"
            );
            if (user && user.isVerified) {
              req.user = user;
            }
          }
        } catch (jwtErr) {
          // Token expired or invalid: treat as unauthenticated
          req.user = null;
        }
      }
    }
    next();
  } catch (err) {
    next();
  }
};

/**
 * Determines which announcement audiences a user is authorized to see for an event:
 * - "all": Public announcements (visible to all guests and participants)
 * - "registered": Announcements for confirmed attendees
 * - "shortlisted": Announcements for participants whose project has been shortlisted
 * - Organizers, administrators, and assigned judges have access to all visibility tiers.
 */
const getAnnouncementAudiencesForUser = async (event, user) => {
  if (!event) return [];

  if (user) {
    // Administrator override
    if (user.role === "admin") {
      return ["all", "registered", "shortlisted"];
    }

    // Event organizer
    if (
      event.organizer &&
      event.organizer.toString() === user._id.toString()
    ) {
      return ["all", "registered", "shortlisted"];
    }

    // Assigned judge panel
    if (
      event.judges &&
      event.judges.some(
        (j) =>
          (j.user && j.user.toString() === user._id.toString()) ||
          (user.email &&
            j.email &&
            j.email.toLowerCase() === user.email.toLowerCase())
      )
    ) {
      return ["all", "registered", "shortlisted"];
    }

    // Check if user is a confirmed registered participant
    const registration = await Registration.findOne({
      event: event._id,
      $or: [
        { participant: user._id },
        { "teamMembers.user": user._id },
        { "teamMembers.email": user.email?.toLowerCase() },
      ],
      status: "registered",
    });

    if (registration) {
      // Check if participant or their team is shortlisted
      const shortlisted = await Submission.findOne({
        event: event._id,
        $and: [
          {
            $or: [
              { participant: user._id },
              { "teamMembers.email": user.email?.toLowerCase() },
            ],
          },
          {
            $or: [
              { shortlistStatus: "shortlisted" },
              { status: { $in: ["shortlisted", "winner"] } },
            ],
          },
        ],
      });

      if (shortlisted) {
        return ["all", "registered", "shortlisted"];
      }
      return ["all", "registered"];
    }
  }

  // Public guests and unregistered viewers only receive announcements visible to "all"
  return ["all"];
};

// @route   GET /api/announcements/event/:eventId
// @desc    Get announcements for an event, strictly filtered by user's audience qualification
router.get("/event/:eventId", optionalAuth, async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const event = await Event.findById(eventId).select(
      "_id organizer visibility status judges"
    );

    if (!event) return next(new AppError("Event not found.", 404));

    // Status: Draft events can only be accessed by organizers and administrators
    if (event.status === "draft") {
      if (
        !req.user ||
        (req.user.role !== "admin" &&
          event.organizer.toString() !== req.user._id.toString())
      ) {
        return next(
          new AppError("Forbidden: Draft events are not accessible.", 403)
        );
      }
    }

    // Status: Cancelled events are not accessible to public guests
    if (event.status === "cancelled" && !req.user) {
      return next(
        new AppError(
          "Forbidden: Cancelled events are not accessible to public guests.",
          403
        )
      );
    }

    // Visibility: Private events require authentication and attendee authorization
    if (event.visibility === "private") {
      if (!req.user) {
        return next(
          new AppError(
            "Unauthorized: Authentication required to view private event announcements.",
            401
          )
        );
      }

      const audiences = await getAnnouncementAudiencesForUser(event, req.user);
      if (audiences.length === 1 && audiences[0] === "all") {
        return next(
          new AppError(
            "Forbidden: You must be a registered participant or organizer to view announcements for this private event.",
            403
          )
        );
      }
    }

    const allowedAudiences = await getAnnouncementAudiencesForUser(
      event,
      req.user
    );

    const announcements = await Announcement.find({
      event: eventId,
      visibleTo: { $in: allowedAudiences },
    })
      .populate("author", "name avatar role")
      .sort({ isPinned: -1, createdAt: -1 });

    res.status(200).json({ success: true, announcements });
  } catch (err) {
    next(err);
  }
});

// @route   POST /api/announcements/event/:eventId
// @desc    Create an announcement for an event (Organizer or admin only)
router.post(
  "/event/:eventId",
  protect,
  authorize("organizer", "admin"),
  async (req, res, next) => {
    try {
      const event = await Event.findById(req.params.eventId);
      if (!event) return next(new AppError("Event not found.", 404));

      // Resource-level ownership check
      if (
        req.user.role !== "admin" &&
        (!event.organizer ||
          event.organizer.toString() !== req.user._id.toString())
      ) {
        return next(
          new AppError(
            "Forbidden: You are not authorized to post announcements for this event.",
            403
          )
        );
      }

      if (event.status === "cancelled") {
        return next(
          new AppError("Cannot post announcements to a cancelled event.", 400)
        );
      }

      const { title, body, priority, isPinned, visibleTo, sendEmail } = req.body;
      if (!title?.trim())
        return next(new AppError("Announcement title is required.", 400));
      if (!body?.trim())
        return next(new AppError("Announcement body is required.", 400));

      const validVisibilities = ["all", "registered", "shortlisted"];
      const targetVisibility = validVisibilities.includes(visibleTo)
        ? visibleTo
        : "registered";

      const announcement = await Announcement.create({
        event: req.params.eventId,
        author: req.user._id,
        title: title.trim(),
        body: body.trim(),
        priority: priority || "normal",
        isPinned: !!isPinned,
        visibleTo: targetVisibility,
      });

      // Optionally send email to registered participants
      if (sendEmail) {
        try {
          const registrations = await Registration.find({
            event: req.params.eventId,
            status: "registered",
          }).populate("participant", "name email");

          const emailPromises = registrations.map((reg) =>
            sendMailHelper({
              to: reg.participant.email,
              subject: `[${event.title}] ${title}`,
              text: `Hello ${reg.participant.name},\n\n${body}\n\n— ${event.title} Organizer Team`,
              html: `<p>Hello <strong>${reg.participant.name}</strong>,</p><p>${body.replace(/\n/g, "<br>")}</p><p>— <em>${event.title} Organizer Team</em></p>`,
            }).catch(console.error)
          );
          await Promise.all(emailPromises);
        } catch (emailErr) {
          console.error("[Announcements] Email broadcast error:", emailErr);
        }
      }

      await announcement.populate("author", "name avatar role");

      // Emit via socket with audience separation
      try {
        const { getIO } = require("../socket");
        const io = getIO();
        if (io) {
          const targetRoom =
            announcement.visibleTo === "registered"
              ? `event_${req.params.eventId}_registered`
              : announcement.visibleTo === "shortlisted"
              ? `event_${req.params.eventId}_shortlisted`
              : `event_${req.params.eventId}_public`;

          io.to(targetRoom).emit("announcement_live", announcement);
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
// @desc    Quick push announcement to live event banner (Resource-level organizer check enforced)
router.post(
  "/live-push",
  protect,
  authorize("organizer", "admin"),
  async (req, res, next) => {
    try {
      const { eventId, title, body, priority, visibleTo } = req.body;
      if (!eventId) return next(new AppError("Event ID is required.", 400));
      if (!title?.trim())
        return next(new AppError("Title is required.", 400));

      const event = await Event.findById(eventId);
      if (!event) return next(new AppError("Event not found.", 404));

      // Resource-level organizer ownership check
      if (
        req.user.role !== "admin" &&
        (!event.organizer ||
          event.organizer.toString() !== req.user._id.toString())
      ) {
        return next(
          new AppError(
            "Forbidden: You are not authorized to broadcast live announcements for this event.",
            403
          )
        );
      }

      if (event.status === "cancelled") {
        return next(
          new AppError(
            "Cannot broadcast live announcements for a cancelled event.",
            400
          )
        );
      }

      const validVisibilities = ["all", "registered", "shortlisted"];
      const targetVisibility = validVisibilities.includes(visibleTo)
        ? visibleTo
        : "all";

      const announcement = await Announcement.create({
        event: eventId,
        author: req.user._id,
        title: title.trim(),
        body: (body || title).trim(),
        priority: priority || "urgent",
        isPinned: true,
        visibleTo: targetVisibility,
      });

      await announcement.populate("author", "name avatar role");

      // Emit with strict audience separation
      try {
        const { getIO } = require("../socket");
        const io = getIO();
        if (io) {
          const targetRoom =
            announcement.visibleTo === "registered"
              ? `event_${eventId}_registered`
              : announcement.visibleTo === "shortlisted"
              ? `event_${eventId}_shortlisted`
              : `event_${eventId}_public`;

          io.to(targetRoom).emit("announcement_live", announcement);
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
router.put(
  "/:id",
  protect,
  authorize("organizer", "admin"),
  async (req, res, next) => {
    try {
      const announcement = await Announcement.findById(req.params.id);
      if (!announcement)
        return next(new AppError("Announcement not found.", 404));
      if (
        req.user.role !== "admin" &&
        announcement.author.toString() !== req.user._id.toString()
      ) {
        return next(
          new AppError("Not authorized to update this announcement.", 403)
        );
      }

      const { title, body, priority, isPinned, visibleTo } = req.body;
      if (title !== undefined) announcement.title = title.trim();
      if (body !== undefined) announcement.body = body.trim();
      if (priority !== undefined) announcement.priority = priority;
      if (isPinned !== undefined) announcement.isPinned = isPinned;
      if (visibleTo !== undefined && ["all", "registered", "shortlisted"].includes(visibleTo)) {
        announcement.visibleTo = visibleTo;
      }

      await announcement.save();
      await announcement.populate("author", "name avatar role");
      res.status(200).json({ success: true, announcement });
    } catch (err) {
      next(err);
    }
  }
);

// @route   DELETE /api/announcements/:id
// @desc    Delete an announcement (Organizer/author only)
router.delete(
  "/:id",
  protect,
  authorize("organizer", "admin"),
  async (req, res, next) => {
    try {
      const announcement = await Announcement.findById(req.params.id);
      if (!announcement)
        return next(new AppError("Announcement not found.", 404));
      if (
        req.user.role !== "admin" &&
        announcement.author.toString() !== req.user._id.toString()
      ) {
        return next(
          new AppError("Not authorized to delete this announcement.", 403)
        );
      }

      await announcement.deleteOne();
      res.status(200).json({ success: true, message: "Announcement deleted." });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
module.exports.getAnnouncementAudiencesForUser = getAnnouncementAudiencesForUser;
