const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const FacebookStrategy = require("passport-facebook").Strategy;
const User = require("../models/User");

const callbackBaseUrl = process.env.OAUTH_CALLBACK_BASE_URL || `http://localhost:${process.env.PORT || 5000}`;

// 1. Google OAuth Strategy
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: `${callbackBaseUrl}/api/auth/google/callback`,
        proxy: true,
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const email = profile.emails && profile.emails[0] ? profile.emails[0].value.toLowerCase() : null;
          if (!email) {
            return done(new Error("No email found in Google profile"), null);
          }

          let user = await User.findOne({ email });

          if (user) {
            // Update OAuth provider details and avatar if missing
            let hasUpdates = false;
            if (!user.providerId) {
              user.authProvider = "google";
              user.providerId = profile.id;
              user.providerAccessToken = accessToken;
              user.isVerified = true;
              hasUpdates = true;
            }
            if (!user.avatar && profile.photos && profile.photos[0]) {
              user.avatar = profile.photos[0].value;
              hasUpdates = true;
            }
            if (hasUpdates) {
              await user.save();
            }
            return done(null, { user, isNew: false });
          }

          // Create new user record with Step 1 pending (Role & Mobile)
          user = await User.create({
            name: profile.displayName || `${profile.name?.givenName || "User"} ${profile.name?.familyName || ""}`.trim(),
            email,
            avatar: profile.photos && profile.photos[0] ? profile.photos[0].value : "",
            authProvider: "google",
            providerId: profile.id,
            providerAccessToken: accessToken,
            isVerified: true, // Google email is verified
            isMobileVerified: false,
            onboardingStep: 1, // Start at Step 1 for role & phone collection
            isOnboardingComplete: false,
          });

          return done(null, { user, isNew: true });
        } catch (err) {
          return done(err, null);
        }
      }
    )
  );
} else {
  console.log("[OAuth] Google OAuth credentials not configured in .env");
}

// 2. Facebook OAuth Strategy
if (process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET) {
  passport.use(
    new FacebookStrategy(
      {
        clientID: process.env.FACEBOOK_APP_ID,
        clientSecret: process.env.FACEBOOK_APP_SECRET,
        callbackURL: `${callbackBaseUrl}/api/auth/facebook/callback`,
        profileFields: ["id", "displayName", "photos", "email", "name"],
        proxy: true,
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const email = profile.emails && profile.emails[0]
            ? profile.emails[0].value.toLowerCase()
            : `${profile.id}@facebook.user`;

          let user = await User.findOne({ $or: [{ email }, { providerId: profile.id }] });

          if (user) {
            let hasUpdates = false;
            if (!user.providerId) {
              user.authProvider = "facebook";
              user.providerId = profile.id;
              user.providerAccessToken = accessToken;
              user.isVerified = true;
              hasUpdates = true;
            }
            if (!user.avatar && profile.photos && profile.photos[0]) {
              user.avatar = profile.photos[0].value;
              hasUpdates = true;
            }
            if (hasUpdates) {
              await user.save();
            }
            return done(null, { user, isNew: false });
          }

          user = await User.create({
            name: profile.displayName || "Facebook User",
            email,
            avatar: profile.photos && profile.photos[0] ? profile.photos[0].value : "",
            authProvider: "facebook",
            providerId: profile.id,
            providerAccessToken: accessToken,
            isVerified: true,
            isMobileVerified: false,
            onboardingStep: 1,
            isOnboardingComplete: false,
          });

          return done(null, { user, isNew: true });
        } catch (err) {
          return done(err, null);
        }
      }
    )
  );
} else {
  console.log("[OAuth] Facebook OAuth credentials not configured in .env");
}

module.exports = passport;
