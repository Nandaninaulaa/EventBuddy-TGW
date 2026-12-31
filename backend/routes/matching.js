const express = require("express");
const router = express.Router();
const TeamRequest = require("../models/TeamRequest");
const Event = require("../models/Event");
const { hasMatchingEligibility, filterEligibleSeekers } = require("../utils/matchingEligibility");
const { protect, authorize } = require("../middlewares/auth");
const { AppError } = require("../utils/errorHandler");
const openRouterClient = require("../utils/openRouterClient");
const { parseAiJson, sanitizeAiMatchResult } = require("../utils/aiMatchValidation");
const {
  AI_MATCH_SYSTEM_PROMPT,
  getAiMatchBudget,
  buildAiMatchUserPrompt,
  selectAiMatchCandidates,
  isProviderContextLimitError,
} = require("../utils/aiMatchCandidates");

// @route   POST /api/matching/event/:eventId
// @desc    Create or update a team-seeking request (Participant only)
router.post(
  "/event/:eventId",
  protect,
  authorize("participant"),
  async (req, res, next) => {
    try {
      const event = await Event.findById(req.params.eventId);
      if (!event) {
        return next(new AppError("Event not found.", 404));
      }

      if (!(await hasMatchingEligibility(event._id, req.user))) {
        return next(new AppError("You must be registered for this event to seek teammates.", 403));
      }

      const { skills, lookingFor, experience, bio, preferredTrack } = req.body;

      // Upsert: create or update
      const teamRequest = await TeamRequest.findOneAndUpdate(
        { event: event._id, participant: req.user._id },
        {
          skills: skills || [],
          lookingFor: lookingFor || [],
          experience: experience || "intermediate",
          bio: bio || "",
          preferredTrack: preferredTrack || "",
          status: "seeking"
        },
        { new: true, upsert: true, runValidators: true }
      );

      res.status(200).json({
        success: true,
        message: "Team-seeking profile saved!",
        teamRequest,
      });
    } catch (err) {
      if (err.code === 11000) {
        return next(new AppError("You already have a team request for this event.", 400));
      }
      next(err);
    }
  }
);

// @route   GET /api/matching/event/:eventId/my-request
// @desc    Get current user's team request for an event
router.get(
  "/event/:eventId/my-request",
  protect,
  authorize("participant"),
  async (req, res, next) => {
    try {
      const teamRequest = await TeamRequest.findOne({
        event: req.params.eventId,
        participant: req.user._id,
      });

      res.status(200).json({
        success: true,
        teamRequest: teamRequest || null,
      });
    } catch (err) {
      next(err);
    }
  }
);

// @route   GET /api/matching/event/:eventId/seekers
// @desc    List all seeking participants for an event (any registered user)
router.get(
  "/event/:eventId/seekers",
  protect,
  async (req, res, next) => {
    try {
      const requests = await TeamRequest.find({
        event: req.params.eventId,
        status: "seeking",
      })
        .populate("participant", "name email avatar")
        .sort({ createdAt: -1 });
      const seekers = await filterEligibleSeekers(req.params.eventId, requests);

      res.status(200).json({
        success: true,
        count: seekers.length,
        seekers,
      });
    } catch (err) {
      next(err);
    }
  }
);

// @route   POST /api/matching/event/:eventId/ai-suggest
// @desc    Get AI-powered teammate suggestions based on skill complementarity
router.post(
  "/event/:eventId/ai-suggest",
  protect,
  authorize("participant"),
  async (req, res, next) => {
    try {
      if (!(await hasMatchingEligibility(req.params.eventId, req.user))) {
        return next(new AppError("You must be registered for this event to request teammates.", 403));
      }

      // Get current user's team request
      const myRequest = await TeamRequest.findOne({
        event: req.params.eventId,
        participant: req.user._id,
        status: "seeking"
      });

      if (!myRequest) {
        return next(new AppError("Create your team-seeking profile first.", 400));
      }

      // Get all other seekers
      const requests = await TeamRequest.find({
        event: req.params.eventId,
        status: "seeking",
        participant: { $ne: req.user._id }
      }).populate("participant", "name email");
      const allSeekers = await filterEligibleSeekers(req.params.eventId, requests);

      if (allSeekers.length === 0) {
        return res.status(200).json({
          success: true,
          suggestions: [],
          rationale: "No other participants are currently seeking teammates for this event."
        });
      }

      const seekerProfiles = allSeekers.map(s => ({
        id: s._id.toString(),
        name: s.participant?.name || "Anonymous",
        skills: s.skills,
        lookingFor: s.lookingFor,
        experience: s.experience,
        bio: s.bio,
        preferredTrack: s.preferredTrack
      }));

      const myProfile = {
        skills: myRequest.skills,
        lookingFor: myRequest.lookingFor,
        experience: myRequest.experience,
        bio: myRequest.bio,
        preferredTrack: myRequest.preferredTrack
      };

      const selection = selectAiMatchCandidates(
        myProfile,
        seekerProfiles,
        getAiMatchBudget()
      );
      const evaluatedSeekers = allSeekers.filter((seeker) =>
        selection.candidates.some((candidate) => candidate.id === seeker._id.toString())
      );

      if (selection.candidates.length === 0) {
        return res.status(200).json({
          success: true,
          suggestions: [],
          overallAdvice: "",
          bounded: true,
          evaluatedCount: 0,
          eligibleCount: selection.eligibleCount,
          rationale: "No candidate fit inside the configured prompt budget.",
        });
      }

      const response = await openRouterClient.chat.completions.create({
        model: "openai/gpt-4o",
        max_tokens: 1024,
        messages: [
          {
            role: "system",
            content: AI_MATCH_SYSTEM_PROMPT
          },
          {
            role: "user",
            content: buildAiMatchUserPrompt(myProfile, selection.candidates)
          }
        ],
        response_format: { type: "json_object" }
      });

      // Validate model output: only candidates we supplied, valid scores, bounded text
      const content = response?.choices?.[0]?.message?.content;
      const seekersById = new Map(evaluatedSeekers.map(s => [s._id.toString(), s]));
      const result = sanitizeAiMatchResult(parseAiJson(content), [...seekersById.keys()]);

      if (!result) {
        return next(new AppError("AI returned an invalid matching response. Please try again.", 502));
      }

      // Merge validated AI scores with seeker data
      const rankedSeekers = result.rankedMatches.map(match => {
        const seeker = seekersById.get(match.id);
        return {
          ...match,
          participant: seeker.participant || null,
          skills: seeker.skills || [],
          lookingFor: seeker.lookingFor || [],
          experience: seeker.experience || "intermediate",
          bio: seeker.bio || "",
          preferredTrack: seeker.preferredTrack || ""
        };
      });

      res.status(200).json({
        success: true,
        suggestions: rankedSeekers,
        overallAdvice: result.overallAdvice || "",
        bounded: selection.bounded,
        evaluatedCount: selection.evaluatedCount,
        eligibleCount: selection.eligibleCount,
      });
    } catch (err) {
      if (isProviderContextLimitError(err)) {
        return next(new AppError(
          "AI matching exceeded the provider context limit. Try again after the candidate budget is reduced.",
          502
        ));
      }
      next(err);
    }
  }
);

// @route   PUT /api/matching/:id/withdraw
// @desc    Withdraw team-seeking request
router.put(
  "/:id/withdraw",
  protect,
  authorize("participant"),
  async (req, res, next) => {
    try {
      const teamRequest = await TeamRequest.findById(req.params.id);
      if (!teamRequest) {
        return next(new AppError("Team request not found.", 404));
      }

      if (teamRequest.participant.toString() !== req.user._id.toString()) {
        return next(new AppError("Not authorized.", 403));
      }

      teamRequest.status = "withdrawn";
      await teamRequest.save();

      res.status(200).json({
        success: true,
        message: "Your team-seeking request has been withdrawn.",
        teamRequest
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
