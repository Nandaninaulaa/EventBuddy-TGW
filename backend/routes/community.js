const express = require("express");
const router = express.Router();
const Community = require("../models/Community");
const Message = require("../models/Message");
const Poll = require("../models/Poll");
const Event = require("../models/Event");
const { protect } = require("../middlewares/auth");
const { AppError } = require("../utils/errorHandler");

// @route   GET /api/community/event/:eventId
// @desc    Get or auto-create community for an event
router.get("/event/:eventId", protect, async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const event = await Event.findById(eventId);
    if (!event) return next(new AppError("Event not found.", 404));

    let community = await Community.findOne({ event: eventId });

    // Auto-create community if it doesn't exist yet
    if (!community) {
      community = await Community.create({
        event: eventId,
        name: `${event.title} Community`,
        description: `Official collaboration space for ${event.title}`,
        avatar: event.bannerUrl || "",
        members: [
          {
            user: event.organizer,
            role: "admin",
            joinedAt: new Date(),
          },
        ],
      });
    }

    // Check if current user is member, if not auto-join
    const isMember = community.members.some(
      (m) => m.user.toString() === req.user._id.toString()
    );

    if (!isMember) {
      community.members.push({
        user: req.user._id,
        role: req.user.role === "organizer" || req.user.role === "admin" ? "moderator" : "member",
        joinedAt: new Date(),
      });
      await community.save();
    }

    await community.populate("members.user", "name email avatar role");

    res.status(200).json({
      success: true,
      community,
    });
  } catch (err) {
    next(err);
  }
});

// @route   GET /api/community/:communityId/channel/:channelId/messages
// @desc    Get message history for channel
router.get(
  "/:communityId/channel/:channelId/messages",
  protect,
  async (req, res, next) => {
    try {
      const { communityId, channelId } = req.params;
      const limit = parseInt(req.query.limit) || 50;

      const messages = await Message.find({
        community: communityId,
        channel: channelId,
      })
        .populate("sender", "name email avatar role")
        .populate("replyTo", "content sender")
        .sort({ createdAt: 1 })
        .limit(limit);

      res.status(200).json({
        success: true,
        messages,
      });
    } catch (err) {
      next(err);
    }
  }
);

// @route   POST /api/community/:communityId/channel/:channelId/messages
// @desc    Send a message in a channel
router.post(
  "/:communityId/channel/:channelId/messages",
  protect,
  async (req, res, next) => {
    try {
      const { communityId, channelId } = req.params;
      const { content, attachments, replyTo } = req.body;

      if (!content || !content.trim()) {
        return next(new AppError("Message content cannot be empty.", 400));
      }

      const message = await Message.create({
        community: communityId,
        channel: channelId,
        sender: req.user._id,
        content: content.trim(),
        attachments: attachments || [],
        replyTo: replyTo || null,
      });

      await message.populate("sender", "name email avatar role");
      if (replyTo) {
        await message.populate("replyTo", "content sender");
      }

      // Emit real-time message via socket
      try {
        const { getIO } = require("../socket");
        const io = getIO();
        if (io) {
          io.to(`channel_${communityId}_${channelId}`).emit("chat_message", message);
          io.to(`community_${communityId}`).emit("community_activity", {
            channelId,
            message,
          });
        }
      } catch (sErr) {
        console.error("Socket chat emit error:", sErr);
      }

      res.status(201).json({
        success: true,
        message,
      });
    } catch (err) {
      next(err);
    }
  }
);

// @route   POST /api/community/messages/:messageId/react
// @desc    Toggle an emoji reaction on a message
router.post("/messages/:messageId/react", protect, async (req, res, next) => {
  try {
    const { messageId } = req.params;
    const { emoji } = req.body;

    if (!emoji) return next(new AppError("Emoji is required.", 400));

    const message = await Message.findById(messageId);
    if (!message) return next(new AppError("Message not found.", 404));

    const reactionIndex = message.reactions.findIndex((r) => r.emoji === emoji);
    const userId = req.user._id;

    if (reactionIndex > -1) {
      const userIndex = message.reactions[reactionIndex].users.indexOf(userId);
      if (userIndex > -1) {
        // Remove reaction
        message.reactions[reactionIndex].users.splice(userIndex, 1);
        if (message.reactions[reactionIndex].users.length === 0) {
          message.reactions.splice(reactionIndex, 1);
        }
      } else {
        // Add reaction
        message.reactions[reactionIndex].users.push(userId);
      }
    } else {
      // New emoji reaction
      message.reactions.push({ emoji, users: [userId] });
    }

    await message.save();
    await message.populate("sender", "name email avatar role");

    // Emit reaction update
    try {
      const { getIO } = require("../socket");
      const io = getIO();
      if (io) {
        io.to(`channel_${message.community}_${message.channel}`).emit("message_reaction", {
          messageId: message._id,
          reactions: message.reactions,
        });
      }
    } catch (sErr) {
      console.error("Socket reaction emit error:", sErr);
    }

    res.status(200).json({
      success: true,
      reactions: message.reactions,
    });
  } catch (err) {
    next(err);
  }
});

// @route   GET /api/community/:communityId/channel/:channelId/polls
// @desc    Get all polls for a channel
router.get(
  "/:communityId/channel/:channelId/polls",
  protect,
  async (req, res, next) => {
    try {
      const { communityId, channelId } = req.params;
      const polls = await Poll.find({
        community: communityId,
        channel: channelId,
      })
        .populate("creator", "name avatar")
        .sort({ createdAt: -1 });

      res.status(200).json({
        success: true,
        polls,
      });
    } catch (err) {
      next(err);
    }
  }
);

// @route   POST /api/community/:communityId/channel/:channelId/polls
// @desc    Create a new poll
router.post(
  "/:communityId/channel/:channelId/polls",
  protect,
  async (req, res, next) => {
    try {
      const { communityId, channelId } = req.params;
      const { question, options, expiresAt } = req.body;

      if (!question?.trim()) return next(new AppError("Poll question is required.", 400));
      if (!Array.isArray(options) || options.length < 2) {
        return next(new AppError("At least 2 poll options are required.", 400));
      }

      const formattedOptions = options.map((opt, idx) => ({
        id: `opt_${idx + 1}`,
        text: String(opt).trim(),
        votes: [],
      }));

      const poll = await Poll.create({
        community: communityId,
        channel: channelId,
        creator: req.user._id,
        question: question.trim(),
        options: formattedOptions,
        expiresAt: expiresAt || null,
      });

      await poll.populate("creator", "name avatar");

      try {
        const { getIO } = require("../socket");
        const io = getIO();
        if (io) {
          io.to(`channel_${communityId}_${channelId}`).emit("poll_created", poll);
        }
      } catch (sErr) {
        console.error("Socket poll emit error:", sErr);
      }

      res.status(201).json({
        success: true,
        poll,
      });
    } catch (err) {
      next(err);
    }
  }
);

// @route   POST /api/community/polls/:pollId/vote
// @desc    Vote on a poll option
router.post("/polls/:pollId/vote", protect, async (req, res, next) => {
  try {
    const { pollId } = req.params;
    const { optionId } = req.body;

    if (!optionId) return next(new AppError("Option ID is required.", 400));

    const poll = await Poll.findById(pollId);
    if (!poll) return next(new AppError("Poll not found.", 404));

    if (poll.isClosed) return next(new AppError("This poll is closed.", 400));
    if (poll.expiresAt && new Date() > new Date(poll.expiresAt)) {
      poll.isClosed = true;
      await poll.save();
      return next(new AppError("This poll has expired.", 400));
    }

    const userId = req.user._id;

    // Remove user's previous vote on other options in this poll
    poll.options.forEach((opt) => {
      const idx = opt.votes.indexOf(userId);
      if (idx > -1) {
        opt.votes.splice(idx, 1);
      }
    });

    // Add vote to the chosen option
    const targetOption = poll.options.find((opt) => opt.id === optionId);
    if (!targetOption) return next(new AppError("Option not found.", 404));

    targetOption.votes.push(userId);
    await poll.save();
    await poll.populate("creator", "name avatar");

    // Emit live vote update
    try {
      const { getIO } = require("../socket");
      const io = getIO();
      if (io) {
        io.to(`channel_${poll.community}_${poll.channel}`).emit("poll_voted", poll);
      }
    } catch (sErr) {
      console.error("Socket poll vote emit error:", sErr);
    }

    res.status(200).json({
      success: true,
      poll,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
