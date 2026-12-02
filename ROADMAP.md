# OpsForge roadmap

OpsForge is a cloud reliability and incident intelligence portfolio simulator. All infrastructure and recovery outcomes are synthetic. **OpsForge Public Beta — Full app coming soon.** The current public beta lets visitors experience OpsForge's core simulated incident response journey now, while we build and verify the complete application. We wanted to share its magic early. This roadmap describes planned work, not verified delivery.

## Current baseline

The repository documents a React/Vite frontend, Express API, PostgreSQL session snapshots, deterministic incident diagnosis, allowlisted remediation, runbooks and downloadable postmortems. Automated verification remains a milestone.

## P0 — Foundation and public documentation

- [ ] Add a public Documentation page and prominent View on GitHub button on the landing page and workspace navigation, linking to https://github.com/mergemaven11/OpsForge.
- [ ] Publish getting-started, architecture, API, deployment, troubleshooting, security and contributing guides under docs/.
- [ ] Link this roadmap from README and the public documentation.
- [ ] Verify all documentation links, mobile navigation and anonymous access.

## P0 — GitHub Actions and engineering workflows

- [ ] PR CI: frozen pnpm install, TypeScript checks, lint, unit tests and production build using Node 24.
- [ ] Integration CI: disposable PostgreSQL, schema initialization, session isolation, concurrent updates, failure injection, dry-run, remediation and reset tests.
- [ ] Browser CI: Playwright walkthrough, mobile layout, documentation and GitHub navigation checks.
- [ ] Security CI: dependency review, secret scanning and container vulnerability scanning.
- [ ] Release/deployment workflow: protected main branch, required green checks, versioned artifacts, deployment smoke tests and rollback instructions.
- [ ] Documentation workflow: validate Markdown and internal links.
- [ ] Use least-privilege workflow permissions and never expose deployment secrets to untrusted pull requests.

Acceptance: workflows are committed under .github/workflows, execute successfully, and publish actionable results. Deployment remains gated on verified checks and configured hosting.

## P1 — Reproducible infrastructure

- [ ] Docker Compose for frontend/API/PostgreSQL and local development.
- [ ] Versioned database migrations and health/readiness endpoints.
- [ ] Backup, restore and rollback documentation; verify against disposable data.

Acceptance: a fresh checkout starts with documented commands and passes a full incident lifecycle.

## P1 — Incident response workflows

- [ ] Versioned runbook CRUD, approval and audit history.
- [ ] Incident lifecycle: detect → triage → acknowledge → investigate → dry-run → approve → simulate remediation → verify → postmortem.
- [ ] Add workflow templates for container crashes, networking, database failures and resource exhaustion where supported by the simulation engine.
- [ ] Test invalid transitions, duplicate requests and failed recovery.

Acceptance: every transition is validated server-side and recorded; arbitrary shell execution remains prohibited.

## P1 — Observability and reliability

- [ ] Simulated telemetry streaming, reconnect behavior and service dependency topology.
- [ ] Configurable SLOs, error budgets and incident timelines.
- [ ] Clearly distinguish synthetic and unavailable data.

## P1 — Security and operational hardening

- [ ] Application-level RBAC, session abuse prevention, retention and audit logs.
- [ ] Rate limits, authorization tests and secret management guidance.

## P2 — Portfolio and reporting

- [ ] Scenario catalog, reproducible recruiter walkthroughs and exportable reliability reports.
- [ ] Accessibility and responsive layout verification.
- [ ] Publish release notes with verified capabilities and known limitations.

## Definition of done

Each milestone requires implementation, tests, documentation, passing applicable CI, review and merge. Do not mark planned features complete without evidence. Do not provision paid infrastructure without approval.
