# Security Policy

The EventBuddy maintainers take the security of our platform and users seriously. This document outlines how to responsibly disclose suspected security vulnerabilities and what you can expect in return.

---

## 1. Supported Scope

EventBuddy is under active development and licensing review. Security updates and fixes are applied to the default branch (`main`) and active hardening branches:

| Version / Branch | Supported | Notes |
|---|---|---|
| `main` | :white_check_mark: Yes | Default branch for approved releases and security patches. |
| Legacy tags / forks | :x: No | Please update to the latest `main` revision. |

---

## 2. Reporting a Vulnerability

> [!WARNING]
> **Do NOT Report Security Vulnerabilities via Public GitHub Issues**
> Never open a public issue, discussion thread, or pull request to disclose a suspected security vulnerability. Public disclosure before a fix is prepared puts live deployments and user data at risk.

### Preferred Reporting Method: GitHub Private Vulnerability Reporting

When enabled in repository settings, security vulnerabilities should be reported via **GitHub Private Vulnerability Reporting**:

1. Navigate to the **Security** tab of the repository: `https://github.com/TGW-Innovators/EventBuddy-TGW/security`.
2. Click on **Advisories** and select **Report a vulnerability**.
3. Fill out the report form with relevant reproduction details.

> [!IMPORTANT]
> **Project Admin Verification Required**
> Having this `SECURITY.md` file in the repository does **not** automatically turn on GitHub Private Vulnerability Reporting. Its current activation status in repository settings cannot be verified via unauthenticated API checks and requires Project Admin verification under:
> `Settings -> Code security and analysis -> Private vulnerability reporting -> Enable`.

### Alternative Reporting Channel

If **Report a vulnerability** is not active under the Security tab, contact the **TGW-Innovators** repository administrators privately through direct maintainer channels without publishing exploit details publicly.

---

## 3. Architecture & Deployment Security Assumptions

- **Single-Process Socket.IO & Background Workers**: Real-time room tracking and revocation (`backend/socket/index.js`: `revokeRegistrationAccess`, `revokeShortlistAccess`, `reconcileEventSockets`) as well as the AI screening queue (`backend/utils/screeningQueue.js`) operate in-memory within a single Node.js process. Running multiple backend replicas without a shared Socket.IO adapter (e.g., Redis) will prevent cross-process real-time socket eviction, although REST endpoints and live `typing` checks re-verify MongoDB state on each request.
- **No Unverified Client Identity**: Privileged API routes, announcement audience selection, and WebSocket room subscriptions rely on server-verified JWT identities (`req.user` / `socket.user`) with `isVerified === true`.

---

## 4. What to Include in a Responsible Report

To help us investigate and triage your report efficiently, please include:

- **Vulnerability Type**: (e.g., IDOR, SQL/NoSQL Injection, SSRF, Broken Authentication, Privilege Escalation).
- **Affected Component**: Specific file paths, API endpoints, or UI workflows.
- **Severity Assessment**: Your estimate of the impact and exploitability.
- **Steps to Reproduce**: A clear, step-by-step reproduction guide or safe Proof of Concept (PoC).
- **Potential Impact**: What an attacker could achieve if the vulnerability were exploited.
- **Suggested Remediation**: (Optional) Recommended code changes or security controls.

---

## 5. Response & Remediation Process

When a security report is submitted:

1. **Acknowledgment**: Maintainers will confirm receipt of the report and begin initial triage.
2. **Investigation**: Maintainers will verify the vulnerability in an isolated development environment and assess its scope.
3. **Fix Development**: A patch will be developed and tested in a private fork or advisory workspace.
4. **Disclosure & Release**: Once the fix is merged to `main`, an advisory will be published and credit will be granted to the reporter.

---

## 6. Responsible Disclosure & Recognition

We appreciate the ethical security research community. If you report a valid vulnerability following responsible disclosure guidelines, we will happily:
- Credit you in the security advisory and release notes (or respect your choice to remain anonymous).
- Provide a public letter or note of appreciation for your contribution to project safety.
