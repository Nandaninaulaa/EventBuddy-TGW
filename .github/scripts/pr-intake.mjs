/**
 * Pull request intake, author assignment, and maintainer review-request automation.
 * Runs in trusted default-branch context (`workflow_run` / `workflow_dispatch`).
 *
 * Responsibilities:
 * 1. Post one idempotent contributor onboarding welcome comment without claiming CI passed.
 * 2. Automatically assign the PR author while preserving existing PR assignees.
 * 3. Request review from configured repository maintainer (`vars.PR_REVIEWER`),
 *    deferring draft PRs until ready for review and never requesting self-review.
 */

import { MARKERS, isTrustedBotComment } from './lib/constants.mjs';
import { parseUsernameArg } from './lib/command-parser.mjs';
import { createGitHubClient } from './lib/github-client.mjs';
import { welcomePullRequestComment } from './lib/response-templates.mjs';
import { resolvePullRequestFromWorkflowRun } from './lib/workflow-run-pr.mjs';

const SUPPORTED_DIRECT_PR_ACTIONS = new Set([
  'opened',
  'reopened',
  'ready_for_review'
]);

function isPermissionDeniedError(err) {
  return (
    err?.status === 403 ||
    /\b403\b|resource not accessible by integration/i.test(err?.message || '')
  );
}

function isBotUser(user) {
  return (
    !user ||
    !user.login ||
    user.type === 'Bot' ||
    user.login.endsWith('[bot]')
  );
}

function extractLogins(users) {
  if (!Array.isArray(users)) return [];
  const seen = new Set();
  const logins = [];
  for (const user of users) {
    const login = typeof user === 'string' ? user : user?.login;
    if (!login) continue;
    const key = login.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    logins.push(login);
  }
  return logins;
}

/**
 * Normalizes a GitHub reviewer login configured via `vars.PR_REVIEWER`.
 * Never falls back to organization names or hardcoded accounts.
 */
export function normalizeReviewerLogin(rawReviewer) {
  if (!rawReviewer || typeof rawReviewer !== 'string') {
    return { configured: false, valid: false, login: null };
  }
  const stripped = rawReviewer.trim().replace(/^@/, '');
  if (!stripped) {
    return { configured: false, valid: false, login: null };
  }
  const validated = parseUsernameArg(stripped);
  if (!validated) {
    return { configured: true, valid: false, login: null, raw: rawReviewer };
  }
  return { configured: true, valid: true, login: validated };
}

/**
 * Ensures the PR author is assigned to the PR while preserving existing assignees
 * and verifying final state from GitHub API metadata.
 */
export async function ensurePullRequestAuthorAssigned({ client, pr }) {
  const authorLogin = pr.user?.login;
  const existingAssignees = extractLogins(pr.assignees);
  const existingLower = new Set(existingAssignees.map((l) => l.toLowerCase()));

  if (existingLower.has(authorLogin.toLowerCase())) {
    return {
      mutated: false,
      status: 'already_assigned',
      finalAssignees: existingAssignees
    };
  }

  try {
    await client.addAssignees(pr.number, [authorLogin]);
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      throw new Error(
        `GitHub denied assigning PR author @${authorLogin} on PR #${pr.number} with HTTP 403. Ensure pull-request-intake.yml runs in trusted default-branch context with 'pull-requests: write' and verify Settings -> Actions -> General -> Workflow permissions. (${err.message})`
      );
    }
    throw err;
  }

  const verifiedPr = await client.getPullRequest(pr.number);
  const finalAssignees = extractLogins(verifiedPr?.assignees);
  const finalLower = new Set(finalAssignees.map((l) => l.toLowerCase()));

  if (!finalLower.has(authorLogin.toLowerCase())) {
    throw new Error(
      `PR assignee verification failed on PR #${pr.number}: author @${authorLogin} was absent after assignment.`
    );
  }

  const dropped = existingAssignees.filter((l) => !finalLower.has(l.toLowerCase()));
  if (dropped.length > 0) {
    throw new Error(
      `PR assignee verification failed on PR #${pr.number}: existing assignees [${dropped.join(', ')}] were not preserved.`
    );
  }

  return {
    mutated: true,
    status: 'assigned_author',
    finalAssignees
  };
}

/**
 * Requests a review from the configured repository maintainer unless the PR is
 * a draft, the maintainer is the PR author, or review was already requested/submitted.
 */
export async function ensureMaintainerReviewRequested({
  client,
  pr,
  reviewerLogin
}) {
  const warnings = [];
  const parsedReviewer = normalizeReviewerLogin(reviewerLogin);

  if (!parsedReviewer.configured) {
    warnings.push(
      `Repository variable 'PR_REVIEWER' is not configured. Skipping automatic maintainer review request for PR #${pr.number}; add vars.PR_REVIEWER in repository Settings -> Secrets and variables -> Actions -> Variables.`
    );
    return {
      mutated: false,
      requested: false,
      status: 'missing_reviewer_config',
      finalRequestedReviewers: extractLogins(pr.requested_reviewers),
      warnings
    };
  }

  if (!parsedReviewer.valid || !parsedReviewer.login) {
    warnings.push(
      `Configured PR_REVIEWER '${reviewerLogin}' is not a valid GitHub username. Skipping automatic maintainer review request for PR #${pr.number}.`
    );
    return {
      mutated: false,
      requested: false,
      status: 'invalid_reviewer_config',
      finalRequestedReviewers: extractLogins(pr.requested_reviewers),
      warnings
    };
  }

  const targetReviewer = parsedReviewer.login;
  const existingReviewers = extractLogins(pr.requested_reviewers);
  const existingLower = new Set(existingReviewers.map((l) => l.toLowerCase()));

  if (pr.draft) {
    return {
      mutated: false,
      requested: false,
      status: 'deferred_draft',
      reviewer: targetReviewer,
      finalRequestedReviewers: existingReviewers,
      warnings
    };
  }

  if (pr.user?.login && targetReviewer.toLowerCase() === pr.user.login.toLowerCase()) {
    return {
      mutated: false,
      requested: false,
      status: 'skipped_self_review',
      reviewer: targetReviewer,
      finalRequestedReviewers: existingReviewers,
      warnings
    };
  }

  if (existingLower.has(targetReviewer.toLowerCase())) {
    return {
      mutated: false,
      requested: true,
      status: 'already_requested',
      reviewer: targetReviewer,
      finalRequestedReviewers: existingReviewers,
      warnings
    };
  }

  if (typeof client.listPullRequestReviews === 'function') {
    const existingReviews = await client.listPullRequestReviews(pr.number);
    const alreadyReviewed = (Array.isArray(existingReviews) ? existingReviews : []).some(
      (rev) => rev?.user?.login?.toLowerCase() === targetReviewer.toLowerCase()
    );
    if (alreadyReviewed) {
      return {
        mutated: false,
        requested: false,
        status: 'already_reviewed',
        reviewer: targetReviewer,
        finalRequestedReviewers: existingReviewers,
        warnings
      };
    }
  }

  try {
    await client.requestReviewers(pr.number, [targetReviewer]);
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      throw new Error(
        `GitHub denied requesting review from @${targetReviewer} on PR #${pr.number} with HTTP 403. Ensure pull-request-intake.yml runs in trusted default-branch context with 'pull-requests: write' and verify Settings -> Actions -> General -> Workflow permissions. (${err.message})`
      );
    }
    throw err;
  }

  const verifiedPr = await client.getPullRequest(pr.number);
  const finalRequestedReviewers = extractLogins(verifiedPr?.requested_reviewers);
  const finalLower = new Set(finalRequestedReviewers.map((l) => l.toLowerCase()));

  if (!finalLower.has(targetReviewer.toLowerCase())) {
    throw new Error(
      `PR reviewer verification failed on PR #${pr.number}: @${targetReviewer} was absent from requested_reviewers after mutation.`
    );
  }

  const dropped = existingReviewers.filter((l) => !finalLower.has(l.toLowerCase()));
  if (dropped.length > 0) {
    throw new Error(
      `PR reviewer verification failed on PR #${pr.number}: existing requested reviewers [${dropped.join(', ')}] were not preserved.`
    );
  }

  return {
    mutated: true,
    requested: true,
    status: 'reviewer_requested',
    reviewer: targetReviewer,
    finalRequestedReviewers,
    warnings
  };
}

/**
 * Handles pull request onboarding intake, author assignment, and review request
 * across `workflow_run`, `workflow_dispatch`, or direct `pull_request` payloads.
 */
export async function handlePullRequestIntake({
  client,
  event = {},
  dispatchPrNumber,
  reviewerLogin
}) {
  let pr = event?.pull_request || null;

  const dispatchNum = dispatchPrNumber || event?.inputs?.pr_number;
  if (!pr && dispatchNum) {
    const parsedNum = parseInt(String(dispatchNum), 10);
    if (!Number.isInteger(parsedNum) || parsedNum <= 0) {
      return {
        handled: false,
        action: 'skipped_invalid_dispatch',
        reason: `Invalid dispatch PR number: ${dispatchNum}`,
        warnings: []
      };
    }
    pr = await client.getPullRequest(parsedNum);
  }

  if (!pr && event?.workflow_run) {
    const resolution = await resolvePullRequestFromWorkflowRun({
      client,
      run: event.workflow_run
    });
    if (!resolution.verified || !resolution.prNumber) {
      return {
        handled: false,
        action: 'skipped_unresolved_workflow_run',
        reason: resolution.reason || 'Could not verify associated PR for workflow_run',
        warnings: []
      };
    }
    pr = resolution.pr?.user ? resolution.pr : await client.getPullRequest(resolution.prNumber);
  }

  if (!pr || !pr.number) {
    return {
      handled: false,
      action: 'skipped_missing_pr',
      reason: 'No pull request found in event payload',
      warnings: []
    };
  }

  if (event.action && !event.workflow_run && !SUPPORTED_DIRECT_PR_ACTIONS.has(event.action)) {
    return {
      handled: false,
      action: 'skipped_unsupported_action',
      reason: `Ignored pull request action: ${event.action}`,
      warnings: []
    };
  }

  if (pr.state && pr.state !== 'open') {
    return {
      handled: false,
      action: 'skipped_closed_pr',
      reason: `PR #${pr.number} is not open (${pr.state})`,
      warnings: []
    };
  }

  if (isBotUser(pr.user)) {
    return {
      handled: false,
      action: 'skipped_bot_author',
      reason: 'Ignored bot-authored pull request',
      warnings: []
    };
  }

  if (pr.base?.ref && pr.base.ref !== 'main') {
    return {
      handled: false,
      action: 'skipped_non_main_base',
      prNumber: pr.number,
      reason: `PR #${pr.number} targets '${pr.base.ref}' rather than 'main'`,
      warnings: []
    };
  }

  // Ensure fresh PR metadata (assignees, requested_reviewers, draft) when available
  if (
    typeof client.getPullRequest === 'function' &&
    (!Array.isArray(pr.assignees) || !Array.isArray(pr.requested_reviewers))
  ) {
    pr = await client.getPullRequest(pr.number);
  }

  // 1. Idempotent onboarding welcome comment
  const existingComments = await client.listComments(pr.number);
  const alreadyWelcomed = existingComments.some(
    (c) =>
      isTrustedBotComment(c) &&
      typeof c.body === 'string' &&
      (c.body.includes(MARKERS.PR_INTAKE) || c.body.includes(MARKERS.PR_WELCOME))
  );

  let welcomeResult = {
    mutated: false,
    status: 'already_welcomed',
    commentId: null
  };

  if (!alreadyWelcomed) {
    const body = welcomePullRequestComment(
      pr.user.login,
      pr.number,
      client.owner,
      client.repo
    );

    try {
      const created = await client.createComment(pr.number, body);
      welcomeResult = {
        mutated: true,
        status: 'pr_intake_welcome_posted',
        commentId: created?.id || null
      };
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        throw new Error(
          `GitHub rejected PR intake comment on PR #${pr.number} with HTTP 403. Ensure pull-request-intake.yml runs in trusted default-branch context with 'pull-requests: write' and repository Actions workflow permissions allow read/write tokens (Settings -> Actions -> General -> Workflow permissions). (${err.message})`
        );
      }

      const afterComments = await client.listComments(pr.number).catch(() => null);
      const landed = Array.isArray(afterComments)
        ? afterComments.find(
            (c) =>
              isTrustedBotComment(c) &&
              typeof c.body === 'string' &&
              c.body.includes(MARKERS.PR_INTAKE)
          )
        : null;

      if (!landed) {
        throw err;
      }

      welcomeResult = {
        mutated: true,
        reconciled: true,
        status: 'pr_intake_welcome_posted',
        commentId: landed.id
      };
    }
  }

  // 2. Assign PR author (always runs on open PRs, including drafts)
  const authorAssignment = await ensurePullRequestAuthorAssigned({ client, pr });

  // 3. Request maintainer review (deferred on drafts until ready_for_review)
  const reviewRequest = await ensureMaintainerReviewRequested({
    client,
    pr,
    reviewerLogin
  });

  const warnings = [...(reviewRequest.warnings || [])];
  const anyMutation =
    welcomeResult.mutated || authorAssignment.mutated || reviewRequest.mutated;

  const action = welcomeResult.mutated
    ? 'pr_intake_welcome_posted'
    : anyMutation
    ? 'pr_management_updated'
    : 'already_welcomed';

  return {
    handled: anyMutation,
    action,
    prNumber: pr.number,
    commentId: welcomeResult.commentId,
    ...(welcomeResult.reconciled ? { reconciled: true } : {}),
    welcome: welcomeResult,
    authorAssignment,
    reviewRequest,
    warnings,
    ...(anyMutation ? {} : { reason: 'PR welcome comment, assignee, and reviewer state already up to date' })
  };
}

// CLI entrypoint
if (process.env.GITHUB_EVENT_PATH && process.argv[1]?.endsWith('pr-intake.mjs')) {
  import('node:fs').then(async (fs) => {
    try {
      const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
      const token = process.env.GITHUB_TOKEN;
      const repo = process.env.GITHUB_REPOSITORY;

      if (!token || !repo) {
        console.error('Missing GITHUB_TOKEN or GITHUB_REPOSITORY.');
        process.exit(1);
      }

      const client = createGitHubClient(token, repo);
      const result = await handlePullRequestIntake({
        client,
        event,
        dispatchPrNumber: process.env.DISPATCH_PR_NUMBER,
        reviewerLogin: process.env.PR_REVIEWER_LOGIN
      });
      for (const warn of result.warnings || []) {
        console.warn(`::warning::${warn}`);
      }
      console.log('PR intake result:', JSON.stringify(result));
    } catch (err) {
      console.error('Fatal error during PR intake:', err?.message || err);
      process.exit(1);
    }
  });
}
