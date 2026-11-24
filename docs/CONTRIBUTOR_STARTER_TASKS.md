# Contributor Starter Tasks & Issue Backlog

This document provides a curated list of **proposed starter tasks** designed for new contributors and participants in open-source programs such as **Winter of Code Social (WOCS)**.

> [!NOTE]
> **Proposed Tasks Notice**  
> These are proposed tasks identified during the technical repository audit. They represent genuine improvement opportunities across the codebase. To claim a task, please open a GitHub issue or request assignment from a repository maintainer before starting work.

---

## Recommended GitHub Label Taxonomy

Maintainers should create and use the following label set to categorize issues:

| Label | Color | Purpose |
|---|---|---|
| `good first issue` | `#7057ff` | Welcoming issues with a limited scope suitable for first-time contributors. |
| `help wanted` | `#008672` | Issues where community contributions are actively requested. |
| `documentation` | `#0075ca` | Improvements to README, guides, inline comments, or tutorials. |
| `bug` | `#d73a4a` | Confirmed defects requiring fixes. |
| `enhancement` | `#a2eeef` | New features or workflow enhancements. |
| `frontend` | `#1d76db` | Tasks affecting React, Vite, Tailwind CSS, or client-side logic. |
| `backend` | `#5319e7` | Tasks affecting Node.js, Express, MongoDB, or Socket.IO logic. |
| `security` | `#e11d48` | Security hardening, validation, sanitization, or rate-limiting improvements. |
| `testing` | `#fbca04` | Test suite expansions, mocks, and CI workflows. |
| `difficulty: beginner` | `#0e8a16` | Straightforward tasks involving 1-2 files and clear instructions. |
| `difficulty: intermediate`| `#fb8c00`| Tasks requiring understanding of multi-file data flows or API contracts. |
| `difficulty: advanced` | `#b60205` | Complex tasks involving architecture, real-time protocols, or async workers. |

---

## Curated Starter Tasks

### Task 1: Add Unit Tests for Dynamic Form Builder Services
- **Category**: `backend`, `testing`
- **Difficulty**: `difficulty: beginner`
- **Recommended Labels**: `good first issue`, `backend`, `testing`, `difficulty: beginner`
- **Module / Directory**: `backend/models/Form.js`, `backend/routes/forms.js`, `backend/tests/`
- **Problem / Opportunity**: The custom form engine allows organizers to build dynamic survey forms, but currently lacks dedicated automated tests for form schema validation and response parsing.
- **Expected Work**:
  1. Create `backend/tests/forms.test.js` using Node.js's native test runner (`node:test` and `node:assert`).
  2. Test valid form field types (`text`, `number`, `dropdown`, `checkbox`, `file`).
  3. Verify that responses reject missing required fields.
- **Acceptance Criteria**:
  - `npm test` in `backend/` passes all tests cleanly without network calls.
  - Test covers required field enforcement and unsupported field types.
- **Prerequisites**: Basic understanding of Node.js and JSON schema validation.

---

### Task 2: Implement Signed Token Validation for Team Invitations
- **Category**: `backend`, `security`
- **Difficulty**: `difficulty: intermediate`
- **Recommended Labels**: `security`, `backend`, `difficulty: intermediate`
- **Module / Directory**: `backend/routes/registrations.js`, `backend/utils/emailService.js`
- **Problem / Opportunity**: Team invitation accept/decline links currently pass plain `regId` and `email` parameters. Adding an HMAC or signed cryptographic token ensures only the intended recipient can accept or decline team invitations.
- **Expected Work**:
  1. Generate an HMAC signature (or lightweight signed token with expiration) when dispatching the invitation email.
  2. Verify the signature in `/api/registrations/invitation/:regId/respond` before updating the member's status.
  3. Add test coverage in `backend/tests/` verifying that tampered links are rejected with a 400 or 403 error.
- **Acceptance Criteria**:
  - Valid signed links succeed.
  - Tampered email or registration IDs fail with an informative message.
  - Expired invitation links are rejected cleanly.
- **Prerequisites**: Node.js `crypto` module and Express routing.

---

### Task 3: Add Frontend Form Accessibility (a11y) & Keyboard Navigation
- **Category**: `frontend`, `enhancement`
- **Difficulty**: `difficulty: beginner`
- **Recommended Labels**: `good first issue`, `frontend`, `accessibility`, `difficulty: beginner`
- **Module / Directory**: `frontend/src/pages/auth/`, `frontend/src/components/ui/`
- **Problem / Opportunity**: Several authentication and event creation inputs lack explicit `aria-label`, `aria-describedby`, and keyboard focus styling, impacting screen-reader users.
- **Expected Work**:
  1. Audit `Login.jsx`, `Register.jsx`, `EventCreate.jsx`, and `Modal.jsx` for missing ARIA attributes.
  2. Ensure all interactive buttons, inputs, and modal close buttons have discernible accessible names and focus rings (`focus-visible:ring-2`).
  3. Ensure pressing `Escape` closes open modal dialogs.
- **Acceptance Criteria**:
  - Modals can be navigated and closed using only the keyboard (`Tab`, `Escape`).
  - Screen readers properly announce input labels and error states.
  - Production build (`npm run build`) completes without errors.
- **Prerequisites**: React JSX, HTML5 accessibility standards, Tailwind CSS.

---

### Task 4: Add Automated Unit Tests for Registration Service & Team Matching
- **Category**: `backend`, `testing`
- **Difficulty**: `difficulty: intermediate`
- **Recommended Labels**: `backend`, `testing`, `difficulty: intermediate`
- **Module / Directory**: `backend/models/Registration.js`, `backend/routes/registrations.js`, `backend/tests/`
- **Problem / Opportunity**: Registration logic handles both solo and multi-member team flows with status states (`registered`, `pending_teammates`, `cancelled`), which should be continuously validated via automated tests.
- **Expected Work**:
  1. Create `backend/tests/registrations.test.js`.
  2. Test solo registration model instantiation and default state.
  3. Test team member status transitions (`pending` -> `accepted` / `declined`).
  4. Test that full team acceptance promotes registration status from `pending_teammates` to `registered`.
- **Acceptance Criteria**:
  - All tests execute in-memory with `npm test`.
  - Edge cases such as duplicate team member emails are verified.
- **Prerequisites**: Mongoose model schemas, Node.js `node:test`.

---

### Task 5: Add Local Storage Fallback for File Uploads in Development
- **Category**: `backend`, `enhancement`
- **Difficulty**: `difficulty: intermediate`
- **Recommended Labels**: `backend`, `enhancement`, `difficulty: intermediate`
- **Module / Directory**: `backend/utils/storageService.js`, `backend/server.js`
- **Problem / Opportunity**: Document uploads and event banner uploads currently require active Cloudinary credentials. When developers run EventBuddy locally without Cloudinary, uploads fail.
- **Expected Work**:
  1. Extend `StorageInterface` in `storageService.js` with a `LocalStorageService` class that saves uploaded buffers to `backend/uploads/`.
  2. If `CLOUDINARY_API_KEY` is not configured, fall back gracefully to `LocalStorageService`.
  3. Ensure `server.js` serves `/uploads` statically with appropriate path traversal protection.
- **Acceptance Criteria**:
  - When Cloudinary is not configured, files upload successfully to local disk and return accessible URLs (`http://localhost:5000/uploads/...`).
  - When Cloudinary is configured, Cloudinary upload remains the default.
  - Path traversal is prevented using `path.basename` and safe path resolution.
- **Prerequisites**: Node.js `fs`, `path`, and Express static serving.

---

### Task 6: Implement Frontend Code Splitting & Dynamic Imports
- **Category**: `frontend`, `performance`
- **Difficulty**: `difficulty: intermediate`
- **Recommended Labels**: `frontend`, `performance`, `difficulty: intermediate`
- **Module / Directory**: `frontend/src/App.jsx`, `frontend/vite.config.js`
- **Problem / Opportunity**: The current production JavaScript bundle is approximately 1.45 MB because all pages (dashboards, landing page, forms, charts) are bundled into a single file.
- **Expected Work**:
  1. In `frontend/src/App.jsx`, convert heavy page imports (`AiOrganizerDashboard`, `LandingPage`, `AdminDashboard`, `EmailScheduler`, `EventEdit`) to `React.lazy()` with `Suspense` fallbacks.
  2. Configure manual chunking in `frontend/vite.config.js` for large vendor dependencies (`recharts`, `framer-motion`, `gsap`).
  3. Verify that the primary bundle size drops below 500 kB.
- **Acceptance Criteria**:
  - `npm run build` in `frontend/` produces code-split chunks.
  - Vite warning about chunks > 500 kB is resolved.
  - Page navigation remains smooth with loading indicators.
- **Prerequisites**: React `lazy`/`Suspense`, Vite/Rollup chunking options.

---

### Task 7: Add OpenAPI / Swagger Specification for Backend REST Endpoints
- **Category**: `documentation`, `backend`
- **Difficulty**: `difficulty: beginner`
- **Recommended Labels**: `good first issue`, `documentation`, `backend`, `difficulty: beginner`
- **Module / Directory**: `docs/`, `backend/routes/`
- **Problem / Opportunity**: External developers and API consumers currently need to read route files to inspect request and response schemas.
- **Expected Work**:
  1. Create a machine-readable OpenAPI 3.0 specification file (`docs/openapi.yaml`).
  2. Document core endpoints for `/api/auth`, `/api/events`, `/api/submissions`, and `/api/registrations`.
  3. Include parameter schemas, required headers (Bearer token), and sample response payloads.
- **Acceptance Criteria**:
  - `openapi.yaml` validates against OpenAPI 3.0 schema validators without errors.
  - All documented endpoints correspond to verified code routes.
- **Prerequisites**: OpenAPI 3.0 specification, YAML.
