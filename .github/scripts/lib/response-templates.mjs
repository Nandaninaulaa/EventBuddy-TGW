/**
 * Markdown response templates and machine-readable markers for GitHub automation.
 */

import { MARKERS, WHATSAPP_COMMUNITY_URL } from './constants.mjs';

export function buildAssignmentIntentMarker(username) {
  return `${MARKERS.ASSIGNMENT_INTENT_PREFIX}${String(username || '').toLowerCase()} -->`;
}

export function buildClaimConfirmationMarker(username, issueNumber) {
  return `${MARKERS.CLAIM_CONFIRMATION_PREFIX}${issueNumber}:${String(username || '').toLowerCase()} -->`;
}

export function claimSuccessComment(username, issueNumber) {
  return `${buildClaimConfirmationMarker(username, issueNumber)}
✅ **Issue successfully assigned**

@${username}, you have been successfully assigned to issue #${issueNumber}.

Please review the issue requirements carefully and follow the repository's contribution guidelines while working on this task.

**Join the TGW Contributor Community**

Connect with other contributors and stay updated through our WhatsApp community:

[Join the WhatsApp Community](${WHATSAPP_COMMUNITY_URL})

Happy contributing!`;
}

export function welcomeIssueComment(authorLogin, owner, repo) {
  const repoPath = `${owner}/${repo}`;
  return `${MARKERS.ISSUE_INTAKE}
Hi @${authorLogin}, thank you for opening this issue on **${repoPath}**!

### Contributor Getting Started
- Please review our [Contributing Guide](https://github.com/${repoPath}/blob/main/CONTRIBUTING.md) for local setup, branch naming, and testing expectations.
- Ready to work on an open, unassigned issue? Comment \`/claim\` on its own line to automatically assign yourself.
- Comment \`/status\` to check the current assignment state and labels, or \`/help\` for available commands.
- **Security Notice**: Never disclose security vulnerabilities in public issues. Follow [SECURITY.md](https://github.com/${repoPath}/blob/main/SECURITY.md) for private disclosure guidance.`;
}

export function welcomePullRequestComment(authorLogin, prNumber, owner, repo) {
  const repoPath = `${owner}/${repo}`;
  return `${MARKERS.PR_INTAKE}
### 👋 Welcome @${authorLogin || 'contributor'}!

Thank you for opening pull request **#${prNumber}** on **${repoPath}**!

#### Before Maintainer Review
- Please review our [Contributing Guide](https://github.com/${repoPath}/blob/main/CONTRIBUTING.md) for coding standards and workflow rules.
- Confirm your pull request targets the \`main\` branch.
- Link your assigned GitHub issue using a closing keyword (for example, \`Closes #<issue-number>\`) and ensure you are assigned to that issue (comment \`/claim\` on an unassigned issue to self-assign).
- Complete all required sections in the Pull Request Template (\`## Description\`, \`## Summary of Changes\` / \`## Implementation Details\`, and \`## Testing & Verification\`).

> **Note:** Issue labels, category labels, PR author assignment, maintainer review routing (once ready for review), policy checks, and CI summaries are handled automatically by repository workflows.`;
}

export function helpCommandComment() {
  return `### EventBuddy Issue & PR Commands

**Contributor Commands (Issues)**
- \`/claim\` — Automatically assign yourself to this issue (when open, unlocked, and unassigned).
- \`/unclaim\` — Remove your own assignment from this issue.
- \`/status\` — Display current issue state, assignees, labels, and claim eligibility.
- \`/help\` — Show this command reference.

**Maintainer / Mentor Commands**
- \`/assign @username\` — Assign an eligible contributor to this issue (maintainers/mentors only).
- \`/unassign @username\` — Remove an assignee from this issue (maintainers/mentors only).
- \`/level 1\` | \`/level 2\` | \`/level 3\` — Apply \`wocs\` and the exact WOCS difficulty level on a **pull request** (maintainers/mentors only).

> **Note:** Commands must appear on their own standalone line (not inside code blocks or blockquotes).`;
}

export function statusCommandComment({ issue, isPullRequest }) {
  const assignees = Array.isArray(issue.assignees)
    ? issue.assignees.map((a) => `@${a.login}`).join(', ')
    : '';
  const labels = Array.isArray(issue.labels)
    ? issue.labels.map((l) => `\`${typeof l === 'string' ? l : l.name}\``).join(', ')
    : '';

  const eligibility = isPullRequest
    ? 'Pull requests are not claimable via `/claim`.'
    : issue.state !== 'open'
    ? 'Closed — not open for assignment.'
    : issue.locked
    ? 'Locked — assignment disabled.'
    : assignees
    ? `Already assigned to ${assignees}.`
    : 'Unassigned — contributors may comment `/claim` to self-assign automatically.';

  return `### ${isPullRequest ? 'Pull Request' : 'Issue'} Status Summary

- **State**: \`${issue.state}\`${issue.locked ? ' (locked)' : ''}
- **Assignees**: ${assignees || '_None_'}
- **Labels**: ${labels || '_None_'}
- **Assignment Eligibility**: ${eligibility}`;
}
