/**
 * EventBuddy Futuristic Email Template Engine
 * Theme: Deep Navy (#0F172A), Purple (#7C3AED), Pink (#EC4899), Cyan (#06B6D4)
 * Fully responsive across Gmail, Apple Mail, Outlook, and mobile clients.
 */

const { escapeHtml, sanitizeEmailUrl } = require("../../utils/emailSanitizer");

const baseEmailLayout = ({ title, preheader = "", content, ctaText = "", ctaUrl = "", footerNote = "" }) => {
  const safeTitle = escapeHtml(title);
  const safePreheader = escapeHtml(preheader);
  const safeCtaText = escapeHtml(ctaText);
  const safeCtaUrl = escapeHtml(sanitizeEmailUrl(ctaUrl, ""));
  const safeFooterNote = escapeHtml(footerNote);

  return `
<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${safeTitle}</title>
  <!--[if mso]>
  <noscript>
    <xml>
      <o:OfficeDocumentSettings>
        <o:AllowPNG/>
        <o:PixelsPerInch>96</o:PixelsPerInch>
      </o:OfficeDocumentSettings>
    </xml>
  </noscript>
  <![endif]-->
  <style>
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    body { margin: 0; padding: 0; width: 100% !important; height: 100% !important; background-color: #0F172A; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
    .gradient-cta {
      background: linear-gradient(135deg, #7C3AED 0%, #EC4899 100%);
      color: #FFFFFF !important;
      text-decoration: none;
      padding: 14px 32px;
      border-radius: 12px;
      font-weight: 700;
      font-size: 15px;
      display: inline-block;
      text-align: center;
      letter-spacing: 0.5px;
    }
    @media screen and (max-width: 600px) {
      .container { width: 100% !important; padding: 16px !important; }
      .mobile-stack { display: block !important; width: 100% !important; }
      .cta-wrap { width: 100% !important; }
      .gradient-cta { display: block !important; width: 85% !important; margin: 0 auto !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #0F172A; color: #E2E8F0;">
  <!-- Hidden Preheader Text -->
  <div style="display: none; font-size: 1px; color: #0F172A; line-height: 1px; max-height: 0px; max-width: 0px; opacity: 0; overflow: hidden;">
    ${safePreheader}
  </div>

  <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #0F172A;">
    <tr>
      <td align="center" style="padding: 40px 10px;">
        <!-- Container Card -->
        <table border="0" cellpadding="0" cellspacing="0" width="600" class="container" style="max-width: 600px; width: 100%; background: #1E293B; border: 1px solid rgba(124, 58, 237, 0.25); border-radius: 20px; overflow: hidden; box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);">
          
          <!-- Header / Brand -->
          <tr>
            <td align="center" style="padding: 36px 40px 24px; border-bottom: 1px solid rgba(255, 255, 255, 0.06); background: linear-gradient(180deg, rgba(124, 58, 237, 0.12) 0%, rgba(30, 41, 59, 0) 100%);">
              <table border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center">
                    <div style="display: inline-block; width: 44px; height: 44px; line-height: 44px; background: linear-gradient(135deg, #7C3AED 0%, #EC4899 100%); border-radius: 14px; text-align: center; color: #FFFFFF; font-size: 22px; font-weight: 900; margin-bottom: 12px;">⚡</div>
                    <div style="font-size: 24px; font-weight: 800; color: #FFFFFF; letter-spacing: -0.5px;">
                      Event<span style="color: #06B6D4;">Buddy</span>
                    </div>
                    <div style="font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 2px; color: #94A3B8; margin-top: 4px;">
                      Next-Gen Event OS
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding: 36px 40px 28px; font-size: 15px; line-height: 1.6; color: #CBD5E1;">
              ${content}

              ${safeCtaText && safeCtaUrl ? `
              <table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 32px 0 16px;">
                <tr>
                  <td align="center" class="cta-wrap">
                    <!--[if mso]>
                    <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${safeCtaUrl}" style="height:48px;v-text-anchor:middle;width:240px;" arcsize="25%" fillcolor="#7C3AED">
                    <w:anchorlock/>
                    <center style="color:#ffffff;font-family:sans-serif;font-size:15px;font-weight:bold;">${safeCtaText}</center>
                    </v:roundrect>
                    <![endif]-->
                    <a href="${safeCtaUrl}" target="_blank" rel="noopener noreferrer" class="gradient-cta">${safeCtaText}</a>
                  </td>
                </tr>
              </table>
              ` : ""}

              ${safeFooterNote ? `
              <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid rgba(255, 255, 255, 0.06); font-size: 12px; color: #64748B; text-align: center;">
                ${safeFooterNote}
              </div>
              ` : ""}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 24px 40px 32px; background-color: #0B1120; border-top: 1px solid rgba(255, 255, 255, 0.04); text-align: center; font-size: 12px; color: #64748B; line-height: 1.6;">
              <div style="margin-bottom: 12px;">
                <span style="color: #94A3B8; font-weight: 600;">EventBuddy Platform</span> • Elevating Hackathons & Competitions
              </div>
              <div style="margin-bottom: 8px;">
                This email was sent securely. If you did not make this request, please disregard.
              </div>
              <div style="font-size: 11px; color: #475569;">
                &copy; ${new Date().getFullYear()} EventBuddy. All rights reserved. • <a href="https://eventbuddy.io/privacy" style="color: #7C3AED; text-decoration: none;">Privacy Policy</a>
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
};

/**
 * 1. OTP Verification Email Template
 */
const getOtpEmail = ({ name = "Innovator", otp = "000000", expiryMinutes = 10 }) => {
  const safeName = escapeHtml(name);
  const safeOtp = escapeHtml(otp);
  const safeExpiryMinutes = escapeHtml(expiryMinutes);

  const content = `
    <h2 style="color: #FFFFFF; font-size: 20px; font-weight: 700; margin: 0 0 16px;">Verify Your Identity</h2>
    <p style="margin: 0 0 20px; color: #94A3B8;">
      Hi <strong style="color: #F8FAFC;">${safeName}</strong>, use the single-use verification code below to complete your registration or login on EventBuddy.
    </p>

    <!-- OTP Display Box -->
    <table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 24px 0;">
      <tr>
        <td align="center">
          <div style="display: inline-block; background: #0B1120; border: 2px dashed #7C3AED; border-radius: 16px; padding: 18px 36px; text-align: center;">
            <div style="font-family: 'Courier New', Courier, monospace; font-size: 36px; font-weight: 900; letter-spacing: 8px; color: #06B6D4;">
              ${safeOtp}
            </div>
            <div style="font-size: 11px; font-weight: 600; color: #EC4899; text-transform: uppercase; letter-spacing: 1.5px; margin-top: 6px;">
              Expires in ${safeExpiryMinutes} minutes
            </div>
          </div>
        </td>
      </tr>
    </table>

    <div style="background: rgba(236, 72, 153, 0.08); border-left: 3px solid #EC4899; padding: 12px 16px; border-radius: 6px; font-size: 13px; color: #F472B6; margin-top: 20px;">
      🔒 <strong>Security Warning:</strong> Never share this code with anyone. EventBuddy staff will never ask for your verification code.
    </div>
  `;

  return {
    subject: `[EventBuddy] Your verification code is ${otp}`,
    html: baseEmailLayout({
      title: "Verify Your Email — EventBuddy",
      preheader: `Your 6-digit verification code is ${otp}. Valid for ${expiryMinutes} minutes.`,
      content,
      footerNote: "If you did not request this OTP, you can safely ignore this email.",
    }),
    text: `Hi ${name},\n\nYour EventBuddy verification code is: ${otp}\n\nThis code will expire in ${expiryMinutes} minutes.\nIf you did not make this request, please ignore this email.`
  };
};

/**
 * 2. Welcome Email (Post-Registration)
 */
const getWelcomeEmail = ({ name = "Innovator", role = "participant", dashboardUrl = "https://eventbuddy.io/dashboard" }) => {
  const isOrganizer = role === "organizer";
  const safeName = escapeHtml(name);
  const safeDashboardUrl = sanitizeEmailUrl(dashboardUrl, "https://eventbuddy.io/dashboard");

  const content = `
    <h2 style="color: #FFFFFF; font-size: 22px; font-weight: 800; margin: 0 0 12px;">
      Welcome to EventBuddy, ${safeName}! 🚀
    </h2>
    <p style="margin: 0 0 24px; color: #94A3B8;">
      Your account is fully activated. You are now part of the world's fastest-growing hackathon and technical event platform.
    </p>

    <!-- 3 Quick Start Cards -->
    <table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 24px;">
      <tr>
        <td style="padding-bottom: 12px;">
          <div style="background: #0B1120; border: 1px solid rgba(255,255,255,0.06); border-radius: 12px; padding: 16px;">
            <div style="font-weight: 700; color: #06B6D4; font-size: 15px; margin-bottom: 4px;">
              ${isOrganizer ? "1. Create & Host Events" : "1. Discover Landmark Hackathons"}
            </div>
            <div style="font-size: 13px; color: #94A3B8;">
              ${isOrganizer ? "Launch multi-track hackathons, configure AI screening, and invite judges in minutes." : "Browse trending hackathons, case competitions, and challenges near you or globally."}
            </div>
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding-bottom: 12px;">
          <div style="background: #0B1120; border: 1px solid rgba(255,255,255,0.06); border-radius: 12px; padding: 16px;">
            <div style="font-weight: 700; color: #7C3AED; font-size: 15px; margin-bottom: 4px;">
              ${isOrganizer ? "2. Real-Time Command Center" : "2. Build Dream Teams"}
            </div>
            <div style="font-size: 13px; color: #94A3B8;">
              ${isOrganizer ? "Monitor live submissions, review scores with AI evaluation, and publish live broadcasts." : "Connect with developers, designers, and AI researchers using smart team matching."}
            </div>
          </div>
        </td>
      </tr>
      <tr>
        <td>
          <div style="background: #0B1120; border: 1px solid rgba(255,255,255,0.06); border-radius: 12px; padding: 16px;">
            <div style="font-weight: 700; color: #EC4899; font-size: 15px; margin-bottom: 4px;">
              ${isOrganizer ? "3. Platform-Native Community" : "3. Native Channels & Chat"}
            </div>
            <div style="font-size: 13px; color: #94A3B8;">
              Engage participants in instant community channels with threaded replies, polls, and live announcements.
            </div>
          </div>
        </td>
      </tr>
    </table>
  `;

  return {
    subject: `Welcome to EventBuddy, ${name}! Your Journey Begins 🌟`,
    html: baseEmailLayout({
      title: "Welcome to EventBuddy",
      preheader: "Your EventBuddy account is active. Explore hackathons, build teams, and compete.",
      content,
      ctaText: "Explore EventBuddy Dashboard",
      ctaUrl: safeDashboardUrl,
    }),
    text: `Welcome to EventBuddy, ${name}!\n\nYour account is fully activated.\nLog in to your dashboard to get started: ${safeDashboardUrl}`
  };
};

/**
 * 3. Event Announcement Email
 */
const getAnnouncementEmail = ({ name = "Participant", eventTitle = "Event", title = "New Announcement", body = "", eventUrl = "https://eventbuddy.io" }) => {
  const safeEventTitle = escapeHtml(eventTitle);
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body);
  const safeEventUrl = sanitizeEmailUrl(eventUrl, "https://eventbuddy.io");

  const content = `
    <div style="display: inline-block; background: rgba(6, 182, 212, 0.1); border: 1px solid rgba(6, 182, 212, 0.3); border-radius: 6px; padding: 4px 10px; font-size: 11px; font-weight: 700; color: #06B6D4; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 12px;">
      Live Announcement
    </div>
    <h2 style="color: #FFFFFF; font-size: 20px; font-weight: 800; margin: 0 0 6px;">${safeTitle}</h2>
    <div style="font-size: 13px; color: #94A3B8; margin-bottom: 20px;">
      Event: <strong style="color: #CBD5E1;">${safeEventTitle}</strong>
    </div>

    <div style="background: #0B1120; border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; padding: 20px; font-size: 14px; color: #E2E8F0; line-height: 1.7; white-space: pre-wrap; margin-bottom: 24px;">
${safeBody}
    </div>
  `;

  return {
    subject: `[${eventTitle}] ${title}`,
    html: baseEmailLayout({
      title: `${eventTitle} Announcement`,
      preheader: `${title} — New update from the organizer of ${eventTitle}`,
      content,
      ctaText: "View Event & Community",
      ctaUrl: safeEventUrl,
    }),
    text: `Announcement for ${eventTitle}:\n\n${title}\n\n${body}\n\nView details: ${safeEventUrl}`
  };
};

/**
 * 4. Round Reminder Email
 */
const getRoundReminderEmail = ({ name = "Innovator", eventTitle = "Event", roundName = "Round 1", deadline = "Soon", eventUrl = "https://eventbuddy.io" }) => {
  const safeName = escapeHtml(name);
  const safeEventTitle = escapeHtml(eventTitle);
  const safeRoundName = escapeHtml(roundName);
  const safeDeadline = escapeHtml(deadline);
  const safeEventUrl = sanitizeEmailUrl(eventUrl, "https://eventbuddy.io");

  const content = `
    <h2 style="color: #FFFFFF; font-size: 20px; font-weight: 800; margin: 0 0 8px;">
      ⏰ Round Deadline Approaching!
    </h2>
    <p style="margin: 0 0 20px; color: #94A3B8;">
      Hi <strong style="color: #F8FAFC;">${safeName}</strong>, this is a reminder for your active round in <strong style="color: #06B6D4;">${safeEventTitle}</strong>.
    </p>

    <div style="background: #0B1120; border: 1px solid rgba(124, 58, 237, 0.3); border-radius: 16px; padding: 20px; margin-bottom: 24px;">
      <table border="0" cellpadding="0" cellspacing="0" width="100%">
        <tr>
          <td style="padding-bottom: 10px; font-size: 13px; color: #94A3B8;">Round Phase:</td>
          <td align="right" style="padding-bottom: 10px; font-size: 14px; font-weight: 700; color: #FFFFFF;">${safeRoundName}</td>
        </tr>
        <tr>
          <td style="font-size: 13px; color: #94A3B8;">Submission Deadline:</td>
          <td align="right" style="font-size: 14px; font-weight: 700; color: #EC4899;">${safeDeadline}</td>
        </tr>
      </table>
    </div>

    <p style="font-size: 13px; color: #94A3B8; margin: 0 0 16px;">
      Ensure your deliverables (slides, repo URL, prototype video) are submitted before the timer runs out. You can update your submission anytime prior to the deadline.
    </p>
  `;

  return {
    subject: `[Reminder] ${roundName} Submission Deadline for ${eventTitle}`,
    html: baseEmailLayout({
      title: `Round Deadline Reminder — ${eventTitle}`,
      preheader: `Deadline for ${roundName} in ${eventTitle} is ${deadline}.`,
      content,
      ctaText: "Submit Project Now",
      ctaUrl: safeEventUrl,
    }),
    text: `Hi ${name},\n\nReminder: The deadline for ${roundName} in ${eventTitle} is ${deadline}.\nSubmit your project here: ${safeEventUrl}`
  };
};

/**
 * 5. Submission Confirmation Email
 */
const getSubmissionConfirmationEmail = ({ name = "Innovator", eventTitle = "Event", projectTitle = "Project", submittedAt = new Date().toLocaleString(), eventUrl = "https://eventbuddy.io" }) => {
  const safeName = escapeHtml(name);
  const safeEventTitle = escapeHtml(eventTitle);
  const safeProjectTitle = escapeHtml(projectTitle);
  const safeSubmittedAt = escapeHtml(submittedAt);
  const safeEventUrl = sanitizeEmailUrl(eventUrl, "https://eventbuddy.io");

  const content = `
    <h2 style="color: #FFFFFF; font-size: 20px; font-weight: 800; margin: 0 0 8px;">
      🎉 Project Submission Received!
    </h2>
    <p style="margin: 0 0 20px; color: #94A3B8;">
      Hi <strong style="color: #F8FAFC;">${safeName}</strong>, your project has been successfully uploaded and registered for evaluation.
    </p>

    <div style="background: #0B1120; border: 1px solid rgba(6, 182, 212, 0.3); border-radius: 16px; padding: 20px; margin-bottom: 24px;">
      <table border="0" cellpadding="0" cellspacing="0" width="100%">
        <tr>
          <td style="padding-bottom: 10px; font-size: 13px; color: #94A3B8;">Event:</td>
          <td align="right" style="padding-bottom: 10px; font-size: 14px; font-weight: 700; color: #FFFFFF;">${safeEventTitle}</td>
        </tr>
        <tr>
          <td style="padding-bottom: 10px; font-size: 13px; color: #94A3B8;">Project Title:</td>
          <td align="right" style="padding-bottom: 10px; font-size: 14px; font-weight: 700; color: #06B6D4;">${safeProjectTitle}</td>
        </tr>
        <tr>
          <td style="font-size: 13px; color: #94A3B8;">Submission Time:</td>
          <td align="right" style="font-size: 13px; font-weight: 600; color: #94A3B8;">${safeSubmittedAt}</td>
        </tr>
      </table>
    </div>

    <div style="background: rgba(124, 58, 237, 0.08); border-left: 3px solid #7C3AED; padding: 12px 16px; border-radius: 6px; font-size: 13px; color: #C4B5FD; margin-bottom: 20px;">
      🤖 <strong>AI Evaluation in Progress:</strong> Your submission deliverable is queued for automatic AI screening against the event rubric.
    </div>
  `;

  return {
    subject: `[Confirmed] Submission for ${projectTitle} (${eventTitle})`,
    html: baseEmailLayout({
      title: `Submission Received — ${projectTitle}`,
      preheader: `Your submission for ${projectTitle} in ${eventTitle} has been recorded.`,
      content,
      ctaText: "View Submission Status",
      ctaUrl: safeEventUrl,
    }),
    text: `Hi ${name},\n\nYour project submission "${projectTitle}" for ${eventTitle} was successfully received on ${submittedAt}.\nTrack status: ${safeEventUrl}`
  };
};

/**
 * 6. Shortlist / Result Notification Email
 */
const getShortlistResultEmail = ({ name = "Innovator", eventTitle = "Event", status = "shortlisted", message = "", eventUrl = "https://eventbuddy.io" }) => {
  const isShortlisted = status === "shortlisted" || status === "winner";
  const safeName = escapeHtml(name);
  const safeEventTitle = escapeHtml(eventTitle);
  const safeMessage = escapeHtml(message);
  const safeEventUrl = sanitizeEmailUrl(eventUrl, "https://eventbuddy.io");

  const content = `
    <h2 style="color: #FFFFFF; font-size: 22px; font-weight: 800; margin: 0 0 12px;">
      ${isShortlisted ? "🏆 Congratulations! You have been Shortlisted!" : "Evaluation Update for " + safeEventTitle}
    </h2>
    <p style="margin: 0 0 20px; color: #94A3B8;">
      Hi <strong style="color: #F8FAFC;">${safeName}</strong>, the judging evaluation round for <strong style="color: #06B6D4;">${safeEventTitle}</strong> has concluded.
    </p>

    <div style="background: #0B1120; border: 1px solid ${isShortlisted ? "rgba(16, 185, 129, 0.4)" : "rgba(239, 68, 68, 0.3)"}; border-radius: 16px; padding: 20px; margin-bottom: 24px;">
      <div style="font-size: 12px; text-transform: uppercase; font-weight: 700; color: ${isShortlisted ? "#34D399" : "#F87171"}; margin-bottom: 6px;">
        Result Status
      </div>
      <div style="font-size: 18px; font-weight: 800; color: #FFFFFF; margin-bottom: 12px;">
        ${isShortlisted ? "✨ Candidate Shortlisted for Final Round" : "Participant Completed"}
      </div>
      ${safeMessage ? `
      <div style="font-size: 13px; color: #94A3B8; line-height: 1.6; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 12px; margin-top: 8px;">
        ${safeMessage}
      </div>
      ` : ""}
    </div>
  `;

  return {
    subject: `[Results] ${eventTitle} — ${isShortlisted ? "You are Shortlisted! 🌟" : "Evaluation Result"}`,
    html: baseEmailLayout({
      title: `${eventTitle} Results`,
      preheader: isShortlisted ? `Congratulations ${name}! You have advanced to the next round of ${eventTitle}.` : `Results announced for ${eventTitle}.`,
      content,
      ctaText: "Check Leaderboard & Scorecard",
      ctaUrl: safeEventUrl,
    }),
    text: `Hi ${name},\n\nResults for ${eventTitle}:\nStatus: ${isShortlisted ? "Shortlisted" : "Completed"}\n\n${message}\n\nView details: ${safeEventUrl}`
  };
};

module.exports = {
  baseEmailLayout,
  getOtpEmail,
  getWelcomeEmail,
  getAnnouncementEmail,
  getRoundReminderEmail,
  getSubmissionConfirmationEmail,
  getShortlistResultEmail,
};
