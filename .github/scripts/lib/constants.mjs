/**
 * Shared constants for EventBuddy GitHub contributor and maintainer automation.
 */

export const WOCS_PROGRAM_LABEL = 'wocs';

export const WOCS_LEVEL_LABELS = ['level 1', 'level 2', 'level 3'];

export const KNOWN_COMMANDS = [
  'claim',
  'assign',
  'unclaim',
  'unassign',
  'help',
  'status',
  'level'
];

export const MAINTAINER_PERMISSION_LEVELS = new Set(['admin', 'maintain', 'write']);

export const WHATSAPP_COMMUNITY_URL =
  'https://chat.whatsapp.com/EOcRYsgCbOw6ivxJKizcGR?s=cl&p=a&iam=2';

export const MARKERS = {
  ISSUE_INTAKE: '<!-- eventbuddy:issue-intake:v1 -->',
  PR_INTAKE: '<!-- eventbuddy:pr-intake:v1 -->',
  PR_CI_SUMMARY: '<!-- eventbuddy:pr-ci-summary:v1 -->',
  PR_WELCOME: '<!-- eventbuddy:pr-welcome:v1 -->',
  CLAIM_CONFIRMATION_PREFIX: '<!-- eventbuddy:claim-confirmed:',
  ASSIGNMENT_INTENT_PREFIX: '<!-- eventbuddy:assignment-intent:'
};

/**
 * Returns true if a GitHub comment appears to come from automation rather than
 * a human contributor attempting to spoof a hidden marker.
 */
export function isTrustedBotComment(comment) {
  if (!comment) return false;
  if (!comment.user) return true;
  return (
    comment.user.type === 'Bot' ||
    Boolean(comment.user.login && comment.user.login.endsWith('[bot]'))
  );
}

/**
 * Exact job names configured in .github/workflows/ci.yml.
 * Every expected job must exist, appear once, and conclude with "success"
 * before pull-request-summary.yml reports an all-passing run.
 */
export const EXPECTED_CI_JOBS = [
  'Backend Tests & Quality Checks (Node 22.x)',
  'Backend Tests & Quality Checks (Node 24.x)',
  'Frontend Build & Tests (Node 22.x)',
  'Frontend Build & Tests (Node 24.x)',
  'Automation & Workflow Validation'
];

export const PR_REQUIRED_SECTION_GROUPS = [
  {
    label: 'Description',
    headings: ['## description']
  },
  {
    label: 'Implementation / Changes Summary',
    headings: ['## summary of changes', '## implementation details']
  },
  {
    label: 'Testing & Verification',
    headings: ['## testing & verification']
  }
];
