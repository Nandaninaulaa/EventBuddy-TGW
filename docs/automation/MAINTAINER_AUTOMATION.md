# EventBuddy GitHub Contributor & Maintainer Automation Guide

This document describes the automated GitHub Actions workflows, helper scripts, permissions, commands, and repository-level settings currently implemented in `.github/`.

---

## 1. Workflow Inventory

| Workflow File | Trigger | Purpose | Permissions | Invoked Script |
|---|---|---|---|---|
| `.github/workflows/ci.yml` | `push` (`main`), `pull_request` (`main`: `opened`, `reopened`, `synchronize`, `ready_for_review`) | Runs backend syntax check & tests (Node 22.x & 24.x), frontend tests & build (Node 22.x & 24.x), automation unit tests, workflow security check, and SHA-256 verified `actionlint`. | `contents: read` | `node --test .github/scripts-tests/*.test.mjs`, `node .github/scripts-tests/validate-workflows.mjs` |
| `.github/workflows/codeql.yml` | `push` (`main`), `pull_request` (`main`), weekly Monday `06:00 UTC` cron | Runs CodeQL security and quality analysis across `javascript-typescript` and `actions` (workflow files). | `actions: read`, `contents: read`, `security-events: write` | GitHub `codeql-action` (`v4.39.5` SHA-pinned) |
| `.github/workflows/issue-intake.yml` | `issues: [opened]` | Posts one idempotent onboarding welcome comment on human-created issues using marker `<!-- eventbuddy:issue-intake:v1 -->`. Ignores bots and PRs. | `contents: read`, `issues: write` | `.github/scripts/issue-intake.mjs` |
| `.github/workflows/issue-commands.yml` | `issue_comment: [created]` | Processes standalone contributor and maintainer commands on issues and PRs under a serialized per-issue concurrency group. | `contents: read`, `issues: write`, `pull-requests: write` | `.github/scripts/issue-command.mjs` |
| `.github/workflows/pull-request-intake.yml` | `workflow_run` (`Pull Request Policy`: `completed`), `workflow_dispatch` | Trusted default-branch workflow that posts one idempotent PR contributor onboarding welcome (`<!-- eventbuddy:pr-intake:v1 -->`), automatically assigns the PR author, and requests review from `vars.PR_REVIEWER` once ready for review. | `contents: read`, `pull-requests: write` | `.github/scripts/pr-intake.mjs` |
| `.github/workflows/pull-request-labeler.yml` | `workflow_run` (`Pull Request Policy`: `completed`), `workflow_dispatch` | Trusted default-branch workflow that inherits labels from the PR's primary verified linked issue (including valid WOCS labels when present on that issue) and applies allowlisted category labels (`backend`, `frontend`, `documentation`, `testing`, `github-actions`, `ci`) via `.github/labeler.yml`, creating missing category labels race-safely and verifying final labels. | `contents: read`, `issues: read`, `pull-requests: write` | `.github/scripts/pr-labeler.mjs` |
| `.github/workflows/pull-request-policy.yml` | `pull_request` (`main`: `opened`, `reopened`, `synchronize`, `edited`, `ready_for_review`, `labeled`, `unlabeled`) | Read-only validation of target branch, real linked open issue (not a PR), contributor assignment, PR template sections, and WOCS labels (when applicable). | `contents: read`, `pull-requests: read`, `issues: read` | `.github/scripts/pr-policy.mjs` |
| `.github/workflows/pull-request-label-check.yml` | `pull_request` (`main`: `opened`, `reopened`, `synchronize`, `ready_for_review`, `labeled`, `unlabeled`, `edited`) | Read-only WOCS label gate with bounded retry (3 attempts, 5s delay). Ensures WOCS PRs carry `wocs` and exactly one `level 1` / `level 2` / `level 3`. Non-WOCS PRs pass cleanly. | `contents: read`, `pull-requests: read`, `issues: read` | `.github/scripts/pr-label-check.mjs` |
| `.github/workflows/pull-request-summary.yml` | `workflow_run` (`CI`: `completed`) | Trusted default-branch workflow that evaluates all expected CI jobs via GitHub API and updates one summary comment (`<!-- eventbuddy:pr-ci-summary:v1 -->`). Gracefully handles HTTP 403 comment write denial via step summary without misreporting passing CI. | `contents: read`, `actions: read`, `pull-requests: write` | `.github/scripts/pr-summary.mjs` |

---

## 2. Supported Issue & Pull Request Commands

Commands must appear on their **own standalone line**. Commands embedded inside fenced code blocks (` ``` ` / `~~~`), blockquotes (`>`), inline code backticks, or prose sentences are ignored. Bot comments are always ignored.

### Contributor Commands (Issues Only)

| Command | Who Can Run | Behavior |
|---|---|---|
| `/claim` | Any human commenter (without arguments) | Checks that the issue is `open`, unlocked, and unassigned. Automatically assigns the commenting contributor (`POST /assignees`), re-fetches fresh issue state to verify assignment (rolling back safely on concurrent dual-assignee races without overwriting existing human assignments), and posts confirmation with the TGW contributor WhatsApp community invitation. |
| `/unclaim` | Currently assigned contributor | Verifies caller is in `issue.assignees`, calls GitHub `DELETE /assignees`, re-fetches fresh issue state to confirm removal, and posts confirmation. Never touches another assignee. |
| `/status` | Anyone | Fetches live issue/PR state and posts current state, assignees, labels, and claim eligibility. |
| `/help` | Anyone | Posts available issue and PR command syntax. |

### Maintainer & Mentor Commands

| Command | Context | Authorization | Behavior |
|---|---|---|---|
| `/assign @username` | Issues only | Maintainer (`admin`, `maintain`, `write` collaborator permission) or listed in `vars.CONFIRMED_MENTORS` | Checks that issue is `open`, unlocked, and **unassigned** (never overwrites an existing human assignment). Assigns `@username`, re-fetches fresh issue state, and if a concurrent race added an unexpected extra assignee, safely rolls back ONLY the automated addition while preserving existing human assignments. |
| `/unassign @username` | Issues only | Maintainer or confirmed mentor | Removes `@username` if currently assigned, re-fetches fresh issue state to verify removal, and confirms. |
| `/level 1` \| `/level 2` \| `/level 3` | Pull Requests only | Maintainer or confirmed mentor | Validates PR links an open issue assigned to the PR author, removes conflicting `level 1`/`level 2`/`level 3` labels, applies exact `wocs` and requested `level <N>`, re-fetches fresh PR state to verify final labels, and confirms. Never infers or auto-classifies difficulty from PR files or LOC. |

---

## 3. Maintainer Permission Rules, Mentor & Reviewer Configuration

- GitHub collaborator permissions are checked via `GET /repos/{owner}/{repo}/collaborators/{username}/permission`.
- Only `admin`, `maintain`, and `write` permissions are accepted. **`triage` and `read` permissions are rejected.**
- Project Admins may optionally configure external confirmed WOCS mentors via a GitHub Repository Variable named **`CONFIRMED_MENTORS`** (comma-separated GitHub logins, e.g., `mentor1,mentor2`). No usernames are hardcoded in scripts.
- Project Admins must configure repository variable **`PR_REVIEWER`** (`Settings -> Secrets and variables -> Actions -> Variables -> PR_REVIEWER`) with the GitHub login (without `@`) of the maintainer who should automatically receive PR review requests once ready-for-review PRs open. If unset, `pull-request-intake.yml` emits an explicit `::warning::` rather than guessing an organization or fallback username.

---

## 4. Pull Request Validation, Labeling & Review Routing Rules

1. **Non-Destructive Policy Checks**: Neither `pull-request-policy.yml` nor `pull-request-label-check.yml` automatically closes PRs or modifies PR code/labels. Violations emit actionable `::error::` diagnostics explaining what must be updated.
2. **Linked-Issue Label Inheritance & Category Labeling**: `pull-request-labeler.yml` resolves the PR's primary linked issue identically to `pull-request-policy.yml`, verifies it is a real issue (never another PR), inherits its labels (preserving existing PR labels and refusing to silently pick a side if the linked issue has contradictory WOCS difficulty labels), and adds path-based allowlisted category labels independently without weakening `.github/labeler.yml` protections.
3. **PR Author Assignment & Reviewer Requests**: `pull-request-intake.yml` automatically assigns the PR author (including on drafts while preserving existing assignees) and requests review from `vars.PR_REVIEWER` on ready-for-review PRs (deferring draft PRs until `ready_for_review`, never requesting self-review from the PR author, and avoiding duplicate requests across pushes/synchronizations).
4. **Draft PR Behavior**: Draft PRs receive preliminary checks (base branch `main`, conflicting WOCS difficulty label guard, and advisory warnings if linked issue or WOCS labels are missing). Full checklist, assignment, and missing-label gates, as well as maintainer review requests, activate when the PR is ready for review.
5. **WOCS Scope Isolation**: WOCS label rules apply when the PR or its linked issue carries `wocs` or any `level 1|2|3` label. Unrelated non-WOCS maintenance PRs are not forced to carry WOCS labels.
6. **CI Summary Integrity**: `pull-request-summary.yml` checks out the default branch (`main`) ONLY and queries `/actions/runs/{id}/jobs`. It explicitly requires all 5 expected CI jobs (`Backend Tests & Quality Checks (Node 22.x)`, `Backend Tests & Quality Checks (Node 24.x)`, `Frontend Build & Tests (Node 22.x)`, `Frontend Build & Tests (Node 24.x)`, `Automation & Workflow Validation`) to be present, unique, completed, and concluded as `success` before reporting a pass.

---

## 5. Security Controls Across Workflows

- **No `pull_request_target`**: All PR validation workflows use read-only `pull_request` triggers, and privileged PR intake, assignment/review routing, label inheritance/category labeling, and CI summary workflows run via isolated `workflow_run` on the default branch (`main`) without checking out PR code or downloading PR artifacts.
- **Full Commit-SHA Pinning**: Every third-party action (`actions/checkout`, `actions/setup-node`, `github/codeql-action/*`) is pinned to a verified 40-character commit SHA and maintained via `.github/dependabot.yml`.
- **Least-Privilege Permissions**:
  - `pull-request-intake.yml`: `contents: read`, `pull-requests: write`.
  - `pull-request-labeler.yml`: `contents: read`, `issues: read`, `pull-requests: write`.
  - `pull-request-summary.yml`: `contents: read`, `actions: read`, `pull-requests: write`.
  - `issue-commands.yml`: `contents: read`, `issues: write`, `pull-requests: write`.
- **Safe Expression Handling**: Untrusted GitHub event fields (`issue`, `pull_request`, `comment`) are never interpolated directly into shell `run:` commands; all scripts read structured JSON from `GITHUB_EVENT_PATH`.
- **Serialized Assignment Queue**: `issue-commands.yml` uses `cancel-in-progress: false` per repository/issue so competing `/claim`, `/assign`, and `/unassign` events do not cancel each other mid-flight.

---

## 6. Local Automation Testing & Troubleshooting

Run the automation test suite and static workflow checks locally from the repository root:

```bash
node --test .github/scripts-tests/*.test.mjs
node .github/scripts-tests/validate-workflows.mjs
```

### Troubleshooting Failed Automation
- **Automatic maintainer review skipped with warning**: Configure repository variable `PR_REVIEWER` (`Settings -> Secrets and variables -> Actions -> Variables`) with the maintainer's GitHub username (without `@`), ensuring that account has repository collaborator access so GitHub permits review requests.
- **`pull-request-policy` fails on linked issue**: Ensure the PR body uses a GitHub closing keyword (`Closes #N`, `Fixes #N`, or `Resolves #N`) pointing to an open **issue** (not another PR) assigned to the PR author.
- **`/assign` or `/level` rejected for a mentor**: Verify the commenter has `write`, `maintain`, or `admin` collaborator role, or add their GitHub username to repository variable `CONFIRMED_MENTORS`.
