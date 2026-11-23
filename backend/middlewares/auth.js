const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { AppError } = require("../utils/errorHandler");

const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    try {
      token = req.headers.authorization.split(" ")[1];
      
      if (!token || token === "null" || token === "undefined") {
        return next(new AppError("Not authorized, please log in.", 401));
      }

      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Fetch user and exclude sensitive fields
      req.user = await User.findById(decoded.id).select(
        "-password -otp -otpExpiry -otpAttempts -otpLockUntil -resetPasswordToken -resetPasswordExpiry"
      );

      if (!req.user) {
        return next(new AppError("The user belonging to this token no longer exists.", 401));
      }

      if (!req.user.isVerified) {
        return next(new AppError("Please verify your account before accessing this resource.", 403));
      }

      next();
    } catch (error) {
      console.error("JWT auth error:", error);
      return next(new AppError("Not authorized, token expired or invalid.", 401));
    }
  } else {
    return next(new AppError("Not authorized, no token provided.", 401));
  }
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError("User context missing. Not authorized.", 401));
    }

    if (!roles.includes(req.user.role)) {
      return next(
        new AppError(
          `User role '${req.user.role}' is not authorized to access this resource.`,
          403
        )
      );
    }
    next();
  };
};

module.exports = {
  protect,
  authorize,
};
