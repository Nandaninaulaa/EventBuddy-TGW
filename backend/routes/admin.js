const express = require("express");
const router = express.Router();
const User = require("../models/User");
const Event = require("../models/Event");
const Submission = require("../models/Submission");
const { protect, authorize } = require("../middlewares/auth");
const { AppError } = require("../utils/errorHandler");

// Protect all admin routes
router.use(protect);
router.use(authorize("admin"));

// @route   GET /api/admin/stats
// @desc    Retrieve platform wide statistics
router.get("/stats", async (req, res, next) => {
  try {
    const [userCount, eventCount, submissionCount] = await Promise.all([
      User.countDocuments(),
      Event.countDocuments(),
      Submission.countDocuments()
    ]);

    res.status(200).json({
      success: true,
      stats: {
        users: userCount,
        events: eventCount,
        submissions: submissionCount
      }
    });
  } catch (err) {
    next(err);
  }
});

// @route   GET /api/admin/users
// @desc    Retrieve list of all users
router.get("/users", async (req, res, next) => {
  try {
    const users = await User.find({})
      .select("name email phone role isVerified createdAt")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      users
    });
  } catch (err) {
    next(err);
  }
});

// @route   PUT /api/admin/users/:id/role
// @desc    Update a user's role
router.put("/users/:id/role", async (req, res, next) => {
  try {
    const { role } = req.body;
    const allowedRoles = ["organizer", "participant", "judge", "admin"];

    if (!role || !allowedRoles.includes(role)) {
      return next(new AppError("Please provide a valid role option.", 400));
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return next(new AppError("User not found.", 404));
    }

    // Prevent changing own role to avoid self-lockout
    if (user._id.toString() === req.user._id.toString()) {
      return next(new AppError("You cannot modify your own administrator role.", 400));
    }

    user.role = role;
    await user.save();

    res.status(200).json({
      success: true,
      message: `User role updated to ${role} successfully.`,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
