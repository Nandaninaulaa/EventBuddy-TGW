# Security Policy

The EventBuddy maintainers take the security of our platform and users seriously. This document outlines how to responsibly disclose suspected security vulnerabilities and what you can expect in return.

---

## 1. Supported Versions

EventBuddy is under active open-source development. Security updates and bug fixes are applied exclusively to the latest revision of the default branch:

| Version / Branch | Supported | Notes |
|---|---|---|
| `main` | :white_check_mark: Yes | Actively maintained branch receiving security fixes. |
| Legacy tags / forks | :x: No | Please update to `main` for latest security improvements. |

---

## 2. Reporting a Vulnerability

> [!WARNING]
> **Do NOT Report Security Vulnerabilities via Public GitHub Issues**  
> Never open a public issue, discussion thread, or pull request to disclose a suspected security vulnerability. Public disclosure before a fix is prepared puts live deployments and user data at risk.

### Preferred Reporting Method: GitHub Private Vulnerability Reporting

The primary and preferred method for reporting security vulnerabilities is via **GitHub Private Vulnerability Reporting**:

1. Navigate to the **Security** tab of the repository: `https://github.com/TGW-Innovators/EventBuddy-TGW/security`.
2. Click on **Advisories** and select **Report a vulnerability**.
3. Fill out the report form with relevant reproduction details.

> [!NOTE]
> **Repository Administrator Note**  
> If Private Vulnerability Reporting is not yet toggled on in the repository settings, repository administrators (**TGW-Innovators**) can enable it under:  
> `Settings -> Code security and analysis -> Private vulnerability reporting -> Enable`.

### Alternative Reporting Channel

If GitHub Private Vulnerability Reporting is unavailable, reporters should contact the designated repository administrators privately via GitHub maintainer contact channels. Do not publish exploit details publicly.

---

## 3. What to Include in a Responsible Report

To help us investigate and triage your report efficiently, please include:

- **Vulnerability Type**: (e.g., IDOR, SQL/NoSQL Injection, SSRF, Broken Authentication, Privilege Escalation).
- **Affected Component**: Specific file paths, API endpoints, or UI workflows.
- **Severity Assessment**: Your estimate of the impact and exploitability.
- **Steps to Reproduce**: A clear, step-by-step reproduction guide or safe Proof of Concept (PoC).
- **Potential Impact**: What an attacker could achieve if the vulnerability were exploited.
- **Suggested Remediation**: (Optional) Recommended code changes or security controls.

---

## 4. Response & Remediation Process

When a security report is submitted:

1. **Acknowledgment**: Maintainers will confirm receipt of the report and begin initial triage.
2. **Investigation**: Maintainers will verify the vulnerability in an isolated development environment and assess its scope.
3. **Fix Development**: A patch will be developed and tested in a private fork or advisory workspace.
4. **Disclosure & Release**: Once the fix is merged to `main`, an advisory will be published and credit will be granted to the reporter.

---

## 5. Responsible Disclosure & Recognition

We appreciate the ethical security research community. If you report a valid vulnerability following responsible disclosure guidelines, we will happily:
- Credit you in the security advisory and release notes (or respect your choice to remain anonymous).
- Provide a public letter or note of appreciation for your contribution to project safety.
