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
| `.github/workflows/pull-request-intake.yml` | `workflow_run` (`Pull Request Policy`: `completed`), `workflow_dispatch` | Trusted default-branch workflow that posts one idempotent PR contributor onboarding welcome (`<!-- eventbuddy:pr-intake:v1 -->`) referencing `CONTRIBUTING.md`, `main` targeting, linked issue, and template checklist without claiming CI passed. | `contents: read`, `issues: write`, `pull-requests: read` | `.github/scripts/pr-intake.mjs` |
| `.github/workflows/pull-request-labeler.yml` | `workflow_run` (`Pull Request Policy`: `completed`), `workflow_dispatch` | Trusted default-branch workflow that classifies PR changed files via `.github/labeler.yml` into allowlisted category labels (`backend`, `frontend`, `documentation`, `testing`, `github-actions`, `ci`), creates missing labels race-safely, and verifies final labels. Never applies WOCS difficulty labels or overwrites manual labels. | `contents: read`, `issues: write`, `pull-requests: read` | `.github/scripts/pr-labeler.mjs` |
| `.github/workflows/pull-request-policy.yml` | `pull_request` (`main`: `opened`, `reopened`, `synchronize`, `edited`, `ready_for_review`, `labeled`, `unlabeled`) | Read-only validation of target branch, real linked open issue (not a PR), contributor assignment, PR template sections, and WOCS labels (when applicable). | `contents: read`, `pull-requests: read`, `issues: read` | `.github/scripts/pr-policy.mjs` |
| `.github/workflows/pull-request-label-check.yml` | `pull_request` (`main`: `opened`, `reopened`, `synchronize`, `ready_for_review`, `labeled`, `unlabeled`, `edited`) | Read-only WOCS label gate with bounded retry (3 attempts, 5s delay). Ensures WOCS PRs carry `wocs` and exactly one `level 1` / `level 2` / `level 3`. Non-WOCS PRs pass cleanly. | `contents: read`, `pull-requests: read`, `issues: read` | `.github/scripts/pr-label-check.mjs` |
| `.github/workflows/pull-request-summary.yml` | `workflow_run` (`CI`: `completed`) | Trusted default-branch workflow that evaluates all expected CI jobs via GitHub API and updates one summary comment (`<!-- eventbuddy:pr-ci-summary:v1 -->`). Gracefully handles HTTP 403 comment write denial via step summary without misreporting passing CI. | `contents: read`, `actions: read`, `issues: write`, `pull-requests: read` | `.github/scripts/pr-summary.mjs` |

---

## 2. Supported Issue & Pull Request Commands

Commands must appear on their **own standalone line**. Commands embedded inside fenced code blocks (` ``` ` / `~~~`), blockquotes (`>`), inline code backticks, or prose sentences are ignored. Bot comments are always ignored.

### Contributor Commands (Issues Only)

| Command | Who Can Run | Behavior |
|---|---|---|
| `/claim` | Any human commenter | Checks that the issue is `open`, unlocked, and unassigned. Records an idempotent assignment request (`<!-- eventbuddy:claim-request:<user> -->`) and reminds the contributor that maintainer confirmation is required per `CONTRIBUTING.md`. **Does not auto-assign.** |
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

## 3. Maintainer Permission Rules & Mentor Configuration

- GitHub collaborator permissions are checked via `GET /repos/{owner}/{repo}/collaborators/{username}/permission`.
- Only `admin`, `maintain`, and `write` permissions are accepted. **`triage` and `read` permissions are rejected.**
- Project Admins may optionally configure external confirmed WOCS mentors via a GitHub Repository Variable named **`CONFIRMED_MENTORS`** (comma-separated GitHub logins, e.g., `mentor1,mentor2`). No usernames are hardcoded in scripts.

---

## 4. Pull Request Validation & WOCS Rules

1. **Non-Destructive Policy Checks**: Neither `pull-request-policy.yml` nor `pull-request-label-check.yml` automatically closes PRs or modifies PR code/labels. Violations emit actionable `::error::` diagnostics explaining what must be updated.
2. **Draft PR Behavior**: Draft PRs receive preliminary checks (base branch `main`, conflicting WOCS difficulty label guard, and advisory warnings if linked issue or WOCS labels are missing). Full checklist, assignment, and missing-label gates are deferred until the PR is marked ready for review.
3. **WOCS Scope Isolation**: WOCS label rules apply when the PR or its linked issue carries `wocs` or any `level 1|2|3` label. Unrelated non-WOCS maintenance PRs are not forced to carry WOCS labels.
4. **CI Summary Integrity**: `pull-request-summary.yml` checks out the default branch (`main`) ONLY and queries `/actions/runs/{id}/jobs`. It explicitly requires all 5 expected CI jobs (`Backend Tests & Quality Checks (Node 22.x)`, `Backend Tests & Quality Checks (Node 24.x)`, `Frontend Build & Tests (Node 22.x)`, `Frontend Build & Tests (Node 24.x)`, `Automation & Workflow Validation`) to be present, unique, completed, and concluded as `success` before reporting a pass.

---

## 5. Security Controls Across Workflows

- **No `pull_request_target`**: All PR validation workflows use read-only `pull_request` triggers, and privileged PR intake, category labeling, and CI summary workflows run via isolated `workflow_run` on the default branch (`main`) without checking out PR code or downloading PR artifacts.
- **Full Commit-SHA Pinning**: Every third-party action (`actions/checkout`, `actions/setup-node`, `github/codeql-action/*`) is pinned to a verified 40-character commit SHA and maintained via `.github/dependabot.yml`.
- **Token Permission Assumptions & HTTP 403 Behavior**: All write workflows declare least-privilege permissions (`issues: write` alongside `pull-requests: read`, without requesting PATs or unrestricted write scopes). Repository Admins must ensure `Settings -> Actions -> General -> Workflow permissions` grants default `GITHUB_TOKEN` write capability where needed for `workflow_run` intake/labeler/summary comments. `pr-summary.mjs` degrades cleanly to `GITHUB_STEP_SUMMARY` on HTTP `403` without misreporting passing CI; `pr-intake.mjs` and `pr-labeler.mjs` fail transparently with actionable permission diagnostics on HTTP `403`.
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
- **Summary workflow or PR policy bootstrap notice**: Before automation files are merged into `main`, trusted-base workflows (`pull-request-summary.yml` checking out `main`, and `pull-request-policy.yml` / `pull-request-label-check.yml` checking out `github.event.pull_request.base.sha`) emit an explicit `Bootstrap Notice` and skip script execution rather than executing unreviewed PR head scripts or falsely reporting policy compliance. Full policy and summary validation activate automatically as soon as `.github/scripts/*` land on `main`.
- **`/assign` or `/level` rejected for a mentor**: Verify the commenter has `write`, `maintain`, or `admin` collaborator role, or add their GitHub username to repository variable `CONFIRMED_MENTORS`.
- **`pull-request-policy` fails on linked issue**: Ensure the PR body uses a GitHub closing keyword (`Closes #N`, `Fixes #N`, or `Resolves #N`) pointing to an open **issue** (not another PR) assigned to the PR author.

---

## 7. Manual GitHub Administration & Post-Merge Activation Checklist

The following repository settings require Project Admin verification and **must not** be enabled before PR #2 lands on `main`:

1. **Missing Dependabot / Category Labels**: Ensure `dependencies`, `backend`, `frontend`, `github-actions`, `ci`, `documentation`, and `testing` exist (`pr-labeler.mjs` creates allowlisted category labels idempotently when permitted, and admins should pre-create `dependencies` for Dependabot).
2. **Private Vulnerability Reporting**: Verify enabled under `Settings -> Code security and analysis -> Private vulnerability reporting`.
3. **Actions Permissions & Confirmed Mentors**: Verify `Settings -> Actions -> General -> Workflow permissions` supports `issues: write` / `pull-requests: read` for intake, labeler, and summary workflows; configure repository variable `CONFIRMED_MENTORS` if external WOCS mentors need `/assign` or `/level` access.
4. **Issue #1 Category Label**: Update Issue `#1` (`[Documentation] Clarify the default branch...`) from `bug` to `documentation` while preserving `wocs`, `level 2`, and assignee `ShreyashiGupta2310`.
5. **External Governance Decisions**: Publish approved root `LICENSE` file before removing contributor task publication gates, confirm Code of Conduct confidential reporting email, finalize AI-assisted contribution policy, and configure Discord externally.
6. **Dependabot Security Triage (`minimatch` & Open PRs #3–#11)**: Review open Dependabot PRs `#3–#11` individually. Note that `backend/` resolves `minimatch` across three transitive major versions (`bcrypt@5.1.1` -> `@mapbox/node-pre-gyp@1.0.11` -> `rimraf@3.0.2` -> `glob@7.2.3` -> `minimatch@3.1.5`; `exceljs@4.4.0` -> `archiver@5.3.2` -> `readdir-glob@1.1.3` -> `minimatch@5.1.9`; `nodemon@3.1.14` -> `minimatch@10.2.5`), preventing a single non-breaking `minimatch` bump without ancestor upgrades or tested overrides.
7. **Post-Merge Ruleset Activation Order (`Protect main - PR Review & CI` — currently disabled)**:
   - Confirm all workflow files and `.github/scripts/*` exist on `main`.
   - Open a separate test PR and verify all 7 required status checks pass cleanly (`Backend Tests & Quality Checks (Node 22.x)`, `Backend Tests & Quality Checks (Node 24.x)`, `Frontend Build & Tests (Node 22.x)`, `Frontend Build & Tests (Node 24.x)`, `Automation & Workflow Validation`, `Validate Pull Request & Contributor Policy`, `Validate WOCS Pull Request Labels`), plus PR intake and PR category labeler execution.
   - Verify issue commands on a safe test issue (never Issue #1) and verify PR CI summary posting.
   - Confirm CodeQL dispositions (dismiss verified `optionalAuth` false positives / resolve alerts cleanly) and add CodeQL to required checks once producing an acceptable baseline.
   - Only then toggle `Protect main - PR Review & CI` from disabled to **Active**, and confirm direct pushes, force pushes, branch deletion, 1 approving human review, and conversation resolution are enforced.
