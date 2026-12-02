/**
 * Issue & PR comment command automation.
 *
 * Supported issue commands:
 *   /claim              - Automatically self-assigns the commenting contributor with state verification
 *   /assign @username   - Maintainer/mentor-only issue assignment with state verification
 *   /unclaim            - Removes caller's own assignment
 *   /unassign @username - Maintainer/mentor-only removal of an assignee
 *   /status             - Reports current state, assignees, labels, and eligibility
 *   /help               - Displays command usage
 *
 * Supported PR commands:
 *   /level 1|2|3        - Maintainer/mentor-only WOCS label & difficulty assignment
 */

import {
  MAINTAINER_PERMISSION_LEVELS,
  WOCS_LEVEL_LABELS,
  WOCS_PROGRAM_LABEL,
  isTrustedBotComment
} from './lib/constants.mjs';
import {
  extractAllLinkedIssueNumbers,
  parseCommand,
  parseUsernameArg
} from './lib/command-parser.mjs';
import {
  buildAssignmentIntentMarker,
  buildClaimConfirmationMarker,
  claimSuccessComment,
  helpCommandComment,
  statusCommandComment
} from './lib/response-templates.mjs';
import { createGitHubClient } from './lib/github-client.mjs';

/**
 * Checks whether a GitHub user is authorized as a maintainer or confirmed mentor.
 * Collaborator permissions explicitly require admin, maintain, or write access
 * (triage and read are NOT authorized).
 */
export async function isAuthorizedMaintainer(client, username, confirmedMentors = []) {
  if (!username) return false;
  const normalized = username.toLowerCase();

  const mentorSet = new Set(
    (Array.isArray(confirmedMentors) ? confirmedMentors : [])
      .map((m) => String(m).trim().replace(/^@/, '').toLowerCase())
      .filter(Boolean)
  );
  if (mentorSet.has(normalized)) {
    return true;
  }

  const permData = await client.getCollaboratorPermission(username);
  const perm = permData?.permission;
  return MAINTAINER_PERMISSION_LEVELS.has(perm);
}

/**
 * Parses configured mentor allowlist from CONFIRMED_MENTORS env variable.
 */
export function parseMentorAllowlist(rawEnv) {
  if (!rawEnv || typeof rawEnv !== 'string') return [];
  return rawEnv
    .split(',')
    .map((item) => item.trim().replace(/^@/, ''))
    .filter(Boolean);
}

/**
 * Assigns a single user safely and re-fetches issue metadata to verify assignment
 * and prevent concurrent claim/assign races from leaving dual assignees.
 */
async function assignSingleContributorSafely({ client, issueNumber, targetUser }) {
  await client.addAssignees(issueNumber, [targetUser]);
  const verifiedIssue = await client.getIssue(issueNumber);
  const verifiedAssignees = Array.isArray(verifiedIssue?.assignees)
    ? verifiedIssue.assignees.map((a) => a.login)
    : [];

  const targetLower = targetUser.toLowerCase();
  const matchedLogin = verifiedAssignees.find(
    (login) => login.toLowerCase() === targetLower
  );

  if (!matchedLogin) {
    return {
      ok: false,
      reason: 'verification_failed',
      verifiedAssignees
    };
  }

  if (verifiedAssignees.length > 1) {
    await client.removeAssignees(issueNumber, [matchedLogin]);
    const afterRollback = await client.getIssue(issueNumber);
    const remaining = (afterRollback?.assignees || [])
      .map((a) => `@${a.login}`)
      .join(', ');
    return {
      ok: false,
      reason: 'race_rolled_back',
      remaining
    };
  }

  return {
    ok: true,
    assignedLogin: matchedLogin
  };
}

/**
 * Handles `issue_comment: created` events safely.
 */
export async function handleIssueComment({
  client,
  event,
  confirmedMentors = []
}) {
  const { action, issue, comment } = event || {};

  if (action !== 'created') {
    return { handled: false, reason: `Ignored action: ${action}` };
  }

  if (!issue || !issue.number || !comment) {
    throw new Error('Malformed issue_comment payload: missing issue or comment.');
  }

  // Ignore bot comments
  const commenter = comment.user;
  if (!commenter || !commenter.login || commenter.type === 'Bot' || commenter.login.endsWith('[bot]')) {
    return { handled: false, reason: 'Ignored bot comment' };
  }

  const parsed = parseCommand(comment.body);
  if (!parsed) {
    return { handled: false, reason: 'No standalone command found' };
  }

  const isPullRequest = Boolean(issue.pull_request);
  const { command, args } = parsed;

  // -------------------------------------------------------------------------
  // /help
  // -------------------------------------------------------------------------
  if (command === 'help') {
    await client.createComment(issue.number, helpCommandComment());
    return { handled: true, action: 'help_posted' };
  }

  // -------------------------------------------------------------------------
  // /status
  // -------------------------------------------------------------------------
  if (command === 'status') {
    const freshIssue = await client.getIssue(issue.number);
    await client.createComment(
      issue.number,
      statusCommandComment({ issue: freshIssue, isPullRequest })
    );
    return { handled: true, action: 'status_posted' };
  }

  // -------------------------------------------------------------------------
  // /level <1|2|3> (Pull Requests ONLY)
  // -------------------------------------------------------------------------
  if (command === 'level') {
    if (!isPullRequest) {
      await client.createComment(
        issue.number,
        `@${commenter.login} \`/level\` applies only to **pull requests**, not issues.`
      );
      return { handled: false, reason: '/level invoked on an issue' };
    }

    const levelArg = args.length === 1 ? args[0] : null;
    if (!['1', '2', '3'].includes(levelArg)) {
      await client.createComment(
        issue.number,
        `@${commenter.login} Invalid usage. Specify exactly one level: \`/level 1\`, \`/level 2\`, or \`/level 3\`.`
      );
      return { handled: false, reason: 'Invalid /level argument' };
    }

    const authorized = await isAuthorizedMaintainer(
      client,
      commenter.login,
      confirmedMentors
    );
    if (!authorized) {
      await client.createComment(
        issue.number,
        `@${commenter.login} Only repository maintainers (write/maintain/admin) or confirmed mentors may assign official WOCS difficulty labels.`
      );
      return { handled: false, reason: 'Unauthorized /level attempt' };
    }

    const requestedLabel = `level ${levelArg}`;
    const freshPr = await client.getPullRequest(issue.number);
    const linkedIssueNumbers = extractAllLinkedIssueNumbers(freshPr.body);

    if (linkedIssueNumbers.length === 0) {
      await client.createComment(
        issue.number,
        `@${commenter.login} Cannot apply WOCS level: this PR must reference a linked issue (e.g., \`Closes #123\`).`
      );
      return { handled: false, reason: 'Missing linked issue on PR' };
    }

    const primaryLinkedNumber = linkedIssueNumbers[0];
    const linkedIssue = await client.getIssue(primaryLinkedNumber);

    if (!linkedIssue || linkedIssue.pull_request) {
      await client.createComment(
        issue.number,
        `@${commenter.login} Linked reference \`#${primaryLinkedNumber}\` is not a valid issue (pull requests cannot satisfy linked-issue requirements).`
      );
      return { handled: false, reason: 'Invalid linked issue reference' };
    }

    const prAuthorLogin = freshPr.user?.login?.toLowerCase();
    const issueAssignees = Array.isArray(linkedIssue.assignees)
      ? linkedIssue.assignees.map((a) => a.login.toLowerCase())
      : [];

    if (!prAuthorLogin || !issueAssignees.includes(prAuthorLogin)) {
      await client.createComment(
        issue.number,
        `@${commenter.login} Linked issue #${primaryLinkedNumber} is not assigned to PR author @${freshPr.user?.login || 'unknown'}. Assign the issue first per \`CONTRIBUTING.md\` before applying WOCS level labels.`
      );
      return { handled: false, reason: 'Linked issue not assigned to PR author' };
    }

    // Remove conflicting WOCS level labels
    const currentLabels = Array.isArray(freshPr.labels)
      ? freshPr.labels.map((l) => (typeof l === 'string' ? l : l.name))
      : [];

    for (const levelLabel of WOCS_LEVEL_LABELS) {
      if (levelLabel !== requestedLabel && currentLabels.includes(levelLabel)) {
        await client.removeLabel(issue.number, levelLabel);
      }
    }

    // Add exact 'wocs' and requested level label if missing
    const toAdd = [];
    if (!currentLabels.includes(WOCS_PROGRAM_LABEL)) {
      toAdd.push(WOCS_PROGRAM_LABEL);
    }
    if (!currentLabels.includes(requestedLabel)) {
      toAdd.push(requestedLabel);
    }
    if (toAdd.length > 0) {
      await client.addLabels(issue.number, toAdd);
    }

    // Verify final label state from fresh PR API metadata
    const verifiedPr = await client.getPullRequest(issue.number);
    const verifiedLabels = Array.isArray(verifiedPr.labels)
      ? verifiedPr.labels.map((l) => (typeof l === 'string' ? l : l.name))
      : [];
    const verifiedLevels = WOCS_LEVEL_LABELS.filter((l) =>
      verifiedLabels.includes(l)
    );

    if (
      !verifiedLabels.includes(WOCS_PROGRAM_LABEL) ||
      verifiedLevels.length !== 1 ||
      verifiedLevels[0] !== requestedLabel
    ) {
      throw new Error(
        `Label verification failed on PR #${issue.number}: found labels [${verifiedLabels.join(', ')}]`
      );
    }

    await client.createComment(
      issue.number,
      `Verified and applied \`${WOCS_PROGRAM_LABEL}\` and \`${requestedLabel}\` to PR #${issue.number} (linked issue #${primaryLinkedNumber}, authorized by @${commenter.login}).`
    );
    return {
      handled: true,
      action: 'level_applied',
      level: requestedLabel,
      linkedIssue: primaryLinkedNumber
    };
  }

  // Remaining commands are issue-only
  if (isPullRequest) {
    await client.createComment(
      issue.number,
      `@${commenter.login} \`/${command}\` is only supported on issues, not pull requests.`
    );
    return { handled: false, reason: `Issue command /${command} invoked on PR` };
  }

  // -------------------------------------------------------------------------
  // /claim (Autonomous contributor self-assignment with verification)
  // -------------------------------------------------------------------------
  if (command === 'claim') {
    if (args.length > 0) {
      await client.createComment(
        issue.number,
        `@${commenter.login} \`/claim\` does not accept username arguments and can only assign you (\`@${commenter.login}\`). Comment \`/claim\` on its own line to self-assign.`
      );
      return { handled: false, reason: 'Invalid /claim arguments' };
    }

    const validatedClaimer = parseUsernameArg(commenter.login);
    if (!validatedClaimer) {
      return { handled: false, reason: 'Invalid commenter GitHub login' };
    }

    const freshIssue = await client.getIssue(issue.number);
    if (!freshIssue || freshIssue.pull_request) {
      return { handled: false, reason: 'Issue not found or is a pull request' };
    }

    if (freshIssue.state !== 'open') {
      await client.createComment(
        issue.number,
        `@${validatedClaimer} This issue is currently \`${freshIssue.state}\` and cannot be claimed.`
      );
      return { handled: false, reason: 'Issue is not open' };
    }

    if (freshIssue.locked) {
      await client.createComment(
        issue.number,
        `@${validatedClaimer} This issue is locked and cannot be claimed.`
      );
      return { handled: false, reason: 'Issue is locked' };
    }

    const assignees = Array.isArray(freshIssue.assignees)
      ? freshIssue.assignees.map((a) => a.login)
      : [];

    if (assignees.length > 0) {
      const matchedCaller = assignees.find(
        (login) => login.toLowerCase() === validatedClaimer.toLowerCase()
      );
      if (!matchedCaller) {
        await client.createComment(
          issue.number,
          `@${validatedClaimer} This issue is already assigned to ${assignees.map((a) => `@${a}`).join(', ')}. Existing assignments are preserved and not overwritten.`
        );
        return {
          handled: false,
          action: 'claim_conflict_existing_assignee',
          reason: 'Issue already assigned'
        };
      }

      const marker = buildClaimConfirmationMarker(matchedCaller, issue.number);
      const existingComments = await client.listComments(issue.number);
      const hasTrustedConfirmation = existingComments.some(
        (c) =>
          isTrustedBotComment(c) &&
          typeof c.body === 'string' &&
          c.body.includes(marker)
      );

      if (!hasTrustedConfirmation) {
        await client.createComment(
          issue.number,
          claimSuccessComment(matchedCaller, issue.number)
        );
        return {
          handled: true,
          action: 'claim_confirmation_recovered',
          assignee: matchedCaller
        };
      }

      await client.createComment(
        issue.number,
        `@${matchedCaller} You are already assigned to issue #${issue.number}.`
      );
      return {
        handled: false,
        action: 'claim_already_assigned',
        reason: 'Issue already assigned to caller'
      };
    }

    const outcome = await assignSingleContributorSafely({
      client,
      issueNumber: issue.number,
      targetUser: validatedClaimer
    });

    if (!outcome.ok) {
      if (outcome.reason === 'race_rolled_back') {
        await client.createComment(
          issue.number,
          `@${validatedClaimer} Concurrent assignment conflict detected on issue #${issue.number}. Preserved existing assignment (${outcome.remaining || 'none'}) without overwriting.`
        );
        return { handled: false, action: 'claim_rolled_back_race' };
      }

      await client.createComment(
        issue.number,
        `@${validatedClaimer} Could not verify automatic assignment on issue #${issue.number}. Please check issue permissions or contact a maintainer.`
      );
      return { handled: false, reason: 'Assignment verification failed' };
    }

    await client.createComment(
      issue.number,
      claimSuccessComment(outcome.assignedLogin, issue.number)
    );
    return {
      handled: true,
      action: 'claimed',
      assignee: outcome.assignedLogin
    };
  }

  // -------------------------------------------------------------------------
  // /unclaim (Contributor self-unassignment)
  // -------------------------------------------------------------------------
  if (command === 'unclaim') {
    const freshIssue = await client.getIssue(issue.number);
    const assignees = Array.isArray(freshIssue.assignees)
      ? freshIssue.assignees.map((a) => a.login)
      : [];

    const callerAssigned = assignees.find(
      (login) => login.toLowerCase() === commenter.login.toLowerCase()
    );

    if (!callerAssigned) {
      await client.createComment(
        issue.number,
        `@${commenter.login} You are not currently assigned to this issue. No assignment was modified.`
      );
      return { handled: false, reason: 'Caller is not assigned' };
    }

    await client.removeAssignees(issue.number, [callerAssigned]);
    const verifiedIssue = await client.getIssue(issue.number);
    const stillAssigned = (verifiedIssue.assignees || []).some(
      (a) => a.login.toLowerCase() === callerAssigned.toLowerCase()
    );

    if (stillAssigned) {
      throw new Error(
        `Failed to verify removal of @${callerAssigned} from issue #${issue.number}`
      );
    }

    await client.createComment(
      issue.number,
      `@${callerAssigned} has been unassigned from issue #${issue.number}.`
    );
    return { handled: true, action: 'unclaimed', user: callerAssigned };
  }

  // -------------------------------------------------------------------------
  // /assign @username (Maintainer / Mentor Only)
  // -------------------------------------------------------------------------
  if (command === 'assign') {
    const authorized = await isAuthorizedMaintainer(
      client,
      commenter.login,
      confirmedMentors
    );
    if (!authorized) {
      await client.createComment(
        issue.number,
        `@${commenter.login} Only repository maintainers (write/maintain/admin) or confirmed mentors may run \`/assign\`. Contributors can comment \`/claim\` on an unassigned issue to self-assign automatically.`
      );
      return { handled: false, reason: 'Unauthorized /assign attempt' };
    }

    const targetUser = parseUsernameArg(args[0]);
    if (!targetUser) {
      await client.createComment(
        issue.number,
        `@${commenter.login} Invalid or missing username. Usage: \`/assign @username\`.`
      );
      return { handled: false, reason: 'Invalid /assign username' };
    }

    const freshIssue = await client.getIssue(issue.number);
    if (freshIssue.state !== 'open') {
      await client.createComment(
        issue.number,
        `@${commenter.login} Cannot assign @${targetUser}: issue #${issue.number} is \`${freshIssue.state}\`.`
      );
      return { handled: false, reason: 'Issue not open' };
    }

    if (freshIssue.locked) {
      await client.createComment(
        issue.number,
        `@${commenter.login} Cannot assign @${targetUser}: issue #${issue.number} is locked.`
      );
      return { handled: false, reason: 'Issue locked' };
    }

    const existingAssignees = Array.isArray(freshIssue.assignees)
      ? freshIssue.assignees.map((a) => a.login)
      : [];

    if (existingAssignees.length > 0) {
      const alreadyAssigned = existingAssignees.some(
        (login) => login.toLowerCase() === targetUser.toLowerCase()
      );
      await client.createComment(
        issue.number,
        alreadyAssigned
          ? `@${targetUser} is already assigned to issue #${issue.number}.`
          : `@${commenter.login} Issue #${issue.number} is already assigned to ${existingAssignees.map((a) => `@${a}`).join(', ')}. Existing human assignments are never overwritten automatically.`
      );
      return { handled: false, reason: 'Issue already has assignee' };
    }

    const outcome = await assignSingleContributorSafely({
      client,
      issueNumber: issue.number,
      targetUser
    });

    if (!outcome.ok) {
      if (outcome.reason === 'race_rolled_back') {
        await client.createComment(
          issue.number,
          `@${commenter.login} Concurrent assignment conflict detected on issue #${issue.number}. Safely rolled back automated assignment of @${targetUser}; preserved existing assignment (${outcome.remaining || 'none'}).`
        );
        return { handled: false, action: 'assign_rolled_back_race' };
      }

      await client.createComment(
        issue.number,
        `@${commenter.login} Could not verify assignment of @${targetUser} on issue #${issue.number}. Confirm that @${targetUser} is eligible to be assigned in this repository.`
      );
      return { handled: false, reason: 'Assignment verification failed' };
    }

    const intentMarker = buildAssignmentIntentMarker(outcome.assignedLogin);
    await client.createComment(
      issue.number,
      `${intentMarker}\nAssigned @${outcome.assignedLogin} to issue #${issue.number} (authorized by @${commenter.login}).`
    );
    return { handled: true, action: 'assigned', target: outcome.assignedLogin };
  }

  // -------------------------------------------------------------------------
  // /unassign @username (Maintainer / Mentor Only)
  // -------------------------------------------------------------------------
  if (command === 'unassign') {
    const authorized = await isAuthorizedMaintainer(
      client,
      commenter.login,
      confirmedMentors
    );
    if (!authorized) {
      await client.createComment(
        issue.number,
        `@${commenter.login} Only repository maintainers (write/maintain/admin) or confirmed mentors may run \`/unassign\`.`
      );
      return { handled: false, reason: 'Unauthorized /unassign attempt' };
    }

    const targetUser = parseUsernameArg(args[0]);
    if (!targetUser) {
      await client.createComment(
        issue.number,
        `@${commenter.login} Invalid or missing username. Usage: \`/unassign @username\`.`
      );
      return { handled: false, reason: 'Invalid /unassign username' };
    }

    const freshIssue = await client.getIssue(issue.number);
    const existingAssignees = Array.isArray(freshIssue.assignees)
      ? freshIssue.assignees.map((a) => a.login)
      : [];

    const matchedLogin = existingAssignees.find(
      (login) => login.toLowerCase() === targetUser.toLowerCase()
    );

    if (!matchedLogin) {
      await client.createComment(
        issue.number,
        `@${commenter.login} @${targetUser} is not currently assigned to issue #${issue.number}.`
      );
      return { handled: false, reason: 'Target not assigned' };
    }

    await client.removeAssignees(issue.number, [matchedLogin]);
    const verifiedIssue = await client.getIssue(issue.number);
    const stillAssigned = (verifiedIssue.assignees || []).some(
      (a) => a.login.toLowerCase() === matchedLogin.toLowerCase()
    );

    if (stillAssigned) {
      throw new Error(
        `Failed to verify removal of @${matchedLogin} from issue #${issue.number}`
      );
    }

    await client.createComment(
      issue.number,
      `Unassigned @${matchedLogin} from issue #${issue.number} (authorized by @${commenter.login}).`
    );
    return { handled: true, action: 'unassigned', target: matchedLogin };
  }

  return { handled: false, reason: `Unhandled command: ${command}` };
}

// CLI entrypoint
if (process.env.GITHUB_EVENT_PATH && process.argv[1]?.endsWith('issue-command.mjs')) {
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
      const confirmedMentors = parseMentorAllowlist(process.env.CONFIRMED_MENTORS);
      const result = await handleIssueComment({
        client,
        event,
        confirmedMentors
      });
      console.log('Issue command result:', JSON.stringify(result));
    } catch (err) {
      console.error('Fatal error during issue command execution:', err);
      process.exit(1);
    }
  });
}
