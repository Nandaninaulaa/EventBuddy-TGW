# Contributor Starter Tasks & Audited Backlog

This document tracks **audited engineering tasks** verified against the current EventBuddy codebase.

> [!IMPORTANT]
> **Release Blocker — Licensing & Publication Policy**
> Formal publication of a root `LICENSE` file (intended MIT) is still **pending Project Admin confirmation from TGW-Innovators**. Until the license is finalized and approved:
> - Do **not** treat this backlog as an invitation for unrestricted external code redistribution.
> - Do **not** mass-publish contributor issues on GitHub until the licensing decision is resolved and existing open issues are deduplicated.
> - Official WOCS program classification (`wocs`, `level 1`, `level 2`, `level 3`) is reserved exclusively for confirmed maintainers and mentors.

---

## 1. Repository Label Taxonomy

### Verified Existing Labels in `TGW-Innovators/EventBuddy-TGW`
- **WOCS Program Labels (Maintainer/Mentor-Assigned Only)**: `wocs`, `level 1`, `level 2`, `level 3`
- **Standard Category Labels**: `bug`, `documentation`, `enhancement`, `good first issue`, `help wanted`, `question`, `duplicate`, `invalid`, `wontfix`
- **Existing Repository Tags**: `good-backend`, `good-pr`

### Suggested Category Labels (Pending Project Admin Creation)
If automated dependency PR labeling (`.github/dependabot.yml`) or area filtering is desired, Project Admins should create:
- `dependencies`, `backend`, `frontend`, `github-actions`, `ci`, `security`, `testing`, `accessibility`, `performance`

---

## 2. Backlog Classification Overview

### GitHub tracking and implementation status

Snapshot verified 2026-12-20. GitHub issues and PRs are the source of truth for live status. The original audit descriptions, baseline measurements and expected work below are historical context, not a fresh assessment of outstanding work.

| Task | Existing issue | Implementation PR | Engineering status |
|---|---|---|---|
| Task 1 | [#41](https://github.com/TGW-Innovators/EventBuddy-TGW/issues/41) | [#64](https://github.com/TGW-Innovators/EventBuddy-TGW/pull/64) | Completed and merged |
| Task 2 | No matching record found | None identified | On hold — maintainer security review required |
| Task 3 | [#43](https://github.com/TGW-Innovators/EventBuddy-TGW/issues/43) | [#247](https://github.com/TGW-Innovators/EventBuddy-TGW/pull/247) | Completed and merged |
| Task 4 | [#42](https://github.com/TGW-Innovators/EventBuddy-TGW/issues/42) | [#88](https://github.com/TGW-Innovators/EventBuddy-TGW/pull/88) | Completed and merged |
| Task 5 | [#45](https://github.com/TGW-Innovators/EventBuddy-TGW/issues/45) | [#87](https://github.com/TGW-Innovators/EventBuddy-TGW/pull/87) | Completed and merged |
| Task 6 | [#44](https://github.com/TGW-Innovators/EventBuddy-TGW/issues/44) | [#123](https://github.com/TGW-Innovators/EventBuddy-TGW/pull/123) | Completed and merged |
| Task 7 | [#37](https://github.com/TGW-Innovators/EventBuddy-TGW/issues/37) | [#95](https://github.com/TGW-Innovators/EventBuddy-TGW/pull/95) | Completed and merged |

Status vocabulary: **Not yet tracked** (no matching record found); **Tracked by an existing issue** (no open implementation PR identified); **Under implementation** (linked open PR); **Completed and merged** (confirmed merged PR); **On hold** (explicit licensing or maintainer restriction). A hold may coexist with an implementation status. No directly matching open implementation PR was identified for these seven tasks at the snapshot date. Related work with a different scope is not treated as completing a task.

Before proposing any new issue, search existing issues and PRs (including closed records), check current code, and consult maintainers if scope overlaps. Do not recreate tracked or merged tasks. Use the existing issue for coordination; follow-up work requires a distinct verified gap and applicable approval. For security-sensitive work, follow the private disclosure policy in `SECURITY.md`.

### Publication eligibility and governance (independent of engineering status)

The table below retains the original governance classifications and publication restrictions. These do not authorize publication of new issues, reopening completed work, or WOCS classification. The release blocker above remains in effect until officially updated by the Project Admin.

| ID | Task | Track / Governance Category | Verified Files | Ready to Publish Now? |
|---|---|---|---|---|
| **Task 1** | Unit Tests for Dynamic Form Builder | Verified contributor task (Testing) | `backend/models/Form.js`, `backend/routes/forms.js` | Hold until `LICENSE` approved |
| **Task 2** | Signed Token Validation for Team Invitations | Maintainer-reviewed security work | `backend/routes/registrations.js`, `backend/utils/emailService.js` | Maintainer-only / review-gated |
| **Task 3** | Frontend Form Accessibility (a11y) & Focus Management | Verified contributor task (Frontend) | `frontend/src/components/ui/Modal.jsx`, `frontend/src/pages/auth/Login.jsx`, `frontend/src/pages/auth/MultiStepOnboarding.jsx`, `frontend/src/pages/EventCreate.jsx` | Hold until `LICENSE` approved |
| **Task 4** | Unit Tests for Registration Flows & Team Matching | Verified contributor task (Testing) | `backend/models/Registration.js`, `backend/routes/registrations.js`, `backend/routes/matching.js` | Hold until `LICENSE` approved |
| **Task 5** | Local Storage Fallback for File Uploads in Dev | Product / architecture discussion required | `backend/utils/storageService.js`, `backend/utils/screeningQueue.js`, `backend/server.js` | Needs maintainer design decision |
| **Task 6** | Frontend Code Splitting & Vite 8 Chunk Optimization | Verified contributor task (Performance) | `frontend/src/App.jsx`, `frontend/vite.config.js` | Hold until `LICENSE` approved |
| **Task 7** | OpenAPI 3.0 Specification for REST API | Proposed documentation improvement | `docs/`, `backend/routes/*.js` | Hold until `LICENSE` approved |

---

## 3. Historical Verified Contributor Tasks (Pending License Approval)

### Task 1: Add Unit Tests for Dynamic Form Builder Validation & Responses
- **Tracking / status**: [Issue #41](https://github.com/TGW-Innovators/EventBuddy-TGW/issues/41) · [PR #64](https://github.com/TGW-Innovators/EventBuddy-TGW/pull/64) — completed and merged. Historical audit only; do not duplicate.
- **Category**: `documentation` / `enhancement` (or `testing`, `backend`)
- **Suggested Labels**: `good first issue`, `good-backend` (plus `testing` if created)
- **Verified Files**: `backend/models/Form.js`, `backend/models/FormResponse.js`, `backend/routes/forms.js`, `backend/tests/`
- **Verified Problem**: `Form.js` and `routes/forms.js` implement dynamic form schemas (`formFieldSchema.type` enum: `["text", "email", "dropdown", "checkbox", "radio", "textarea"]`) and response submission (`POST /api/forms/:formId/respond`), but have no dedicated unit or route test file in `backend/tests/`.
- **Expected Work**:
  1. Create `backend/tests/forms.test.js` using Node's native test runner (`node:test` and `node:assert`).
  2. Test valid `formFieldSchema` types (`text`, `email`, `dropdown`, `checkbox`, `radio`, `textarea`) and verify unsupported field types fail Mongoose schema validation.
  3. Test `POST /api/forms/:formId/respond` with mocked Mongoose models to confirm missing required answers or unpublished forms return `400`.
- **Acceptance Criteria**:
  - `npm test` inside `backend/` executes `forms.test.js` offline with zero external DB or network calls.
  - Required-field validation and enum rejection are explicitly asserted.

---

### Task 3: Improve Frontend Form & Modal Accessibility (ARIA & Focus Rings)
- **Tracking / status**: [Issue #43](https://github.com/TGW-Innovators/EventBuddy-TGW/issues/43) · [PR #247](https://github.com/TGW-Innovators/EventBuddy-TGW/pull/247) — completed and merged. Historical audit only; do not duplicate.
- **Category**: `enhancement` (frontend UI)
- **Suggested Labels**: `good first issue` (plus `frontend`, `accessibility` if created)
- **Verified Files**: `frontend/src/components/ui/Modal.jsx`, `frontend/src/pages/auth/Login.jsx`, `frontend/src/pages/auth/MultiStepOnboarding.jsx` (rendered by `Register.jsx`), `frontend/src/pages/EventCreate.jsx`
- **Verified Problem**: `Modal.jsx` already closes on `Escape` and locks body scroll, but lacks `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, and an `aria-label` on the close (`<X />`) icon button. Auth/event forms can also improve `aria-describedby` error linking and visible keyboard focus indicators (`focus-visible:ring-2`).
- **Expected Work**:
  1. Add `role="dialog"`, `aria-modal="true"`, and accessible close button labeling (`aria-label="Close dialog"`) in `Modal.jsx`.
  2. Audit `Login.jsx`, `MultiStepOnboarding.jsx`, and `EventCreate.jsx` for missing form `<label htmlFor>` bindings, `aria-describedby` error messages, and `focus-visible` outlines.
- **Acceptance Criteria**:
  - Modal close control has an accessible name and dialog semantics.
  - `npm test` and `npm run build` inside `frontend/` succeed without errors.

---

### Task 4: Add Automated Unit Tests for Registration Lifecycle & Team Matching
- **Tracking / status**: [Issue #42](https://github.com/TGW-Innovators/EventBuddy-TGW/issues/42) · [PR #88](https://github.com/TGW-Innovators/EventBuddy-TGW/pull/88) — completed and merged. Historical audit only; do not duplicate.
- **Category**: `enhancement` / `good-backend`
- **Suggested Labels**: `good-backend` (plus `testing`, `backend` if created)
- **Verified Files**: `backend/models/Registration.js`, `backend/routes/registrations.js`, `backend/routes/matching.js`, `backend/tests/`
- **Verified Problem**: `Registration.js` defines registration statuses `["pending", "registered", "cancelled", "waitlisted"]` and team member invitation states `["pending", "accepted", "declined"]`, while `matching.js` handles teammate recommendations (`TeamRequest.js`). Neither module currently has dedicated test coverage in `backend/tests/`.
- **Expected Work**:
  1. Create `backend/tests/registrations.test.js` using `node:test`.
  2. Test `Registration` schema validation for solo and team configurations across the verified status enums (`pending`, `registered`, `cancelled`, `waitlisted`).
  3. Test invitation acceptance/decline state transitions and duplicate-member rejection in `routes/registrations.js` using mocked models and mocked email services.
- **Acceptance Criteria**:
  - All tests pass cleanly via `npm test` in `backend/` without real emails or database connections.

---

### Task 6: Implement Frontend Route Code Splitting & Chunk Optimization
- **Tracking / status**: [Issue #44](https://github.com/TGW-Innovators/EventBuddy-TGW/issues/44) · [PR #123](https://github.com/TGW-Innovators/EventBuddy-TGW/pull/123) — completed and merged. Historical audit only; do not duplicate.
- **Category**: `enhancement` (frontend performance)
- **Suggested Labels**: `enhancement` (plus `frontend`, `performance` if created)
- **Verified Files**: `frontend/src/App.jsx`, `frontend/vite.config.js`
- **Verified Baseline Measurement**: Running `npm run build` in `frontend/` (`vite v8.1.3`) currently produces a single primary JavaScript bundle `dist/assets/index-*.js` of **1,460.66 kB** (**406.03 kB** gzipped) and triggers Vite's >500 kB chunk warning.
- **Expected Work**:
  1. Convert heavy page route imports in `frontend/src/App.jsx` (`LandingPage`, `AiOrganizerDashboard`, `AdminDashboard`, `EmailScheduler`, `EventEdit`, etc.) to `React.lazy()` wrapped in `<Suspense>`.
  2. Configure Vite 8 / Rolldown chunk splitting (`build.rolldownOptions.output.codeSplitting` or appropriate vendor chunking) in `frontend/vite.config.js` for large libraries (`recharts`, `framer-motion`, `gsap`).
- **Acceptance Criteria**:
  - `npm run build` outputs split route/vendor chunks with the entry chunk below 500 kB (eliminating the Vite chunk-size warning).
  - `npm test` passes and navigation fallbacks render cleanly.

---

## 4. Historical Proposed Improvements (Require Maintainer / Product Alignment)

### Task 5: Evaluate Local Storage Fallback for File Uploads in Development
- **Tracking / status**: [Issue #45](https://github.com/TGW-Innovators/EventBuddy-TGW/issues/45) · [PR #87](https://github.com/TGW-Innovators/EventBuddy-TGW/pull/87) — completed and merged. Historical audit only; do not duplicate.
- **Track**: Product / architecture discussion required
- **Verified Files**: `backend/utils/storageService.js`, `backend/utils/screeningQueue.js`, `backend/server.js`
- **Verified Context**: `server.js` already mounts static serving at `app.use("/uploads", express.static(path.join(__dirname, "uploads")))`, and `screeningQueue.js` already supports reading local file paths when `fileUrl` does not start with `http://`/`https://`. However, `storageService.js` strictly uses `CloudinaryStorageService`, which fails when Cloudinary credentials are omitted in local development.
- **Open Architectural Question**: Maintainers must decide whether a `LocalStorageService` fallback should be enabled **strictly in non-production environments** (`NODE_ENV !== "production"`) to avoid silent data loss on ephemeral production container filesystems (e.g., Render/Railway), and confirm path sanitization/access controls for uploaded deliverables.

### Task 7: Author OpenAPI 3.0 REST API Specification
- **Tracking / status**: [Issue #37](https://github.com/TGW-Innovators/EventBuddy-TGW/issues/37) · [PR #95](https://github.com/TGW-Innovators/EventBuddy-TGW/pull/95) — completed and merged. Historical audit only; do not duplicate.
- **Track**: Proposed documentation improvement
- **Verified Files**: `docs/`, `backend/routes/*.js`
- **Expected Work**: Document core REST endpoints (`/api/auth`, `/api/events`, `/api/registrations`, `/api/submissions`, `/api/announcements`, `/api/community`) in `docs/openapi.yaml` strictly matching existing Express route definitions and auth headers.

---

## 5. Maintainer-Only / Security-Sensitive Work

> [!WARNING]
> **Security-Sensitive Tasks**
> Changes affecting invitation token verification or access control require maintainer oversight and threat-model review before assignment.

### Task 2: Signed Token Validation for Team Invitations
- **Tracking / status**: No directly matching issue or PR identified in the snapshot; on hold for maintainer security review. Do not publish or self-assign.
- **Track**: Maintainer-only or senior security-reviewed work (`security`, `good-backend`)
- **Verified Files**: `backend/routes/registrations.js` (`/invitation/:regId/respond`), `backend/utils/emailService.js`
- **Verified Problem**: Team invitation URLs generated in `backend/routes/registrations.js` currently accept plain `regId` and `email` query parameters without an HMAC signature or expiry check.
- **Expected Work**:
  1. Generate an HMAC-SHA256 signed token (with expiry timestamp and constant-time signature verification via `crypto.timingSafeEqual`) tied to `regId` and normalized `email`.
  2. Verify token integrity and expiry before mutating `member.status` or registration state in `GET /api/registrations/invitation/:regId/respond`.
  3. Add regression tests in `backend/tests/` confirming tampered or expired links are rejected cleanly.
