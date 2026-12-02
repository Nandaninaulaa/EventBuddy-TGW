/**
 * Pull request intake automation script.
 * Posts one helpful contributor onboarding welcome comment when a human opens
 * or reopens a pull request, using trusted base-branch code and a stable marker.
 *
 * Keeps onboarding separate from CI summary generation and never claims CI passed.
 */

import { MARKERS, isTrustedBotComment } from './lib/constants.mjs';
import { createGitHubClient } from './lib/github-client.mjs';
import { welcomePullRequestComment } from './lib/response-templates.mjs';
import { resolvePullRequestFromWorkflowRun } from './lib/workflow-run-pr.mjs';

const SUPPORTED_DIRECT_PR_ACTIONS = new Set(['opened', 'reopened']);

function isPermissionDeniedError(err) {
  return err?.status === 403 || /\b403\b|resource not accessible by integration/i.test(err?.message || '');
}

function isBotUser(user) {
  return !user || !user.login || user.type === 'Bot' || user.login.endsWith('[bot]');
}

/**
 * Handles pull request onboarding intake across `workflow_run`, `workflow_dispatch`,
 * or trusted `pull_request` metadata payloads.
 */
export async function handlePullRequestIntake({ client, event = {}, dispatchPrNumber }) {
  let pr = event?.pull_request || null;

  const dispatchNum = dispatchPrNumber || event?.inputs?.pr_number;
  if (!pr && dispatchNum) {
    const parsedNum = parseInt(String(dispatchNum), 10);
    if (!Number.isInteger(parsedNum) || parsedNum <= 0) {
      return { handled: false, action: 'skipped_invalid_dispatch', reason: `Invalid dispatch PR number: ${dispatchNum}` };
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
        reason: resolution.reason || 'Could not verify associated PR for workflow_run'
      };
    }
    pr = resolution.pr?.user ? resolution.pr : await client.getPullRequest(resolution.prNumber);
  }

  if (!pr || !pr.number) {
    return { handled: false, action: 'skipped_missing_pr', reason: 'No pull request found in event payload' };
  }

  if (event.action && !event.workflow_run && !SUPPORTED_DIRECT_PR_ACTIONS.has(event.action)) {
    return { handled: false, action: 'skipped_unsupported_action', reason: `Ignored pull request action: ${event.action}` };
  }

  if (pr.state && pr.state !== 'open') {
    return { handled: false, action: 'skipped_closed_pr', reason: `PR #${pr.number} is not open (${pr.state})` };
  }

  if (isBotUser(pr.user)) {
    return { handled: false, action: 'skipped_bot_author', reason: 'Ignored bot-authored pull request' };
  }

  const existingComments = await client.listComments(pr.number);
  const alreadyWelcomed = existingComments.some(
    (c) =>
      isTrustedBotComment(c) &&
      typeof c.body === 'string' &&
      (c.body.includes(MARKERS.PR_INTAKE) || c.body.includes(MARKERS.PR_WELCOME))
  );

  if (alreadyWelcomed) {
    return { handled: false, action: 'already_welcomed', prNumber: pr.number, reason: 'PR welcome comment already exists' };
  }

  const body = welcomePullRequestComment(pr.user.login, pr.number, client.owner, client.repo);

  try {
    const created = await client.createComment(pr.number, body);
    return {
      handled: true,
      action: 'pr_intake_welcome_posted',
      prNumber: pr.number,
      commentId: created?.id
    };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      throw new Error(
        `GitHub rejected PR intake comment on PR #${pr.number} with HTTP 403. Ensure pull-request-intake.yml runs in trusted default-branch context with 'pull-requests: write' and repository Actions workflow permissions allow read/write tokens (Settings -> Actions -> General -> Workflow permissions). (${err.message})`
      );
    }

    // Re-check comments to avoid double posting on ambiguous network errors
    const afterComments = await client.listComments(pr.number).catch(() => null);
    const landed = Array.isArray(afterComments)
      ? afterComments.find(
          (c) =>
            isTrustedBotComment(c) &&
            typeof c.body === 'string' &&
            c.body.includes(MARKERS.PR_INTAKE)
        )
      : null;

    if (landed) {
      return {
        handled: true,
        action: 'pr_intake_welcome_posted',
        reconciled: true,
        prNumber: pr.number,
        commentId: landed.id
      };
    }

    throw err;
  }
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
        dispatchPrNumber: process.env.DISPATCH_PR_NUMBER
      });
      console.log('PR intake result:', JSON.stringify(result));
    } catch (err) {
      console.error('Fatal error during PR intake:', err?.message || err);
      process.exit(1);
    }
  });
}
