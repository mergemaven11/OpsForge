# Security policy

## Scope

OpsForge is a portfolio simulation. Its environment, metrics, container health, incidents, remediation outcomes and postmortems are **synthetic**; it must not be used to monitor or remediate production systems.

## Reporting vulnerabilities

Do **not** post sensitive vulnerability details, exploitation steps, credentials or customer data in public issues. Contact the repository maintainer privately using GitHub's private vulnerability reporting when enabled, or a previously established trusted contact channel. Public issue threads are for non-sensitive defects.

## Secure development

- Never commit `DATABASE_URL`, `SESSION_SECRET`, API tokens or provider credentials.
- Use disposable development data for integration tests.
- Enforce isolation and authorization in API handlers, not just the UI.
- Allow only explicitly supported simulated remediation operations.
- Follow supply-chain and least-privilege CI defaults.
- Add regression tests for privacy/security failures.

## Limitations

Application-level role-based access control, advanced abuse prevention and deployment hardening are roadmap work, not verified security guarantees. See [ROADMAP.md](ROADMAP.md).
