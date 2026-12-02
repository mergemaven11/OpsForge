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

## Platform expansion — Docker and Kubernetes

OpsForge aims to combine infrastructure visibility and management with incident intelligence and guided reliability exercises. Portainer is a useful comparison for management capabilities, not a claim of feature parity.

### Operating modes

- **Public beta / simulation:** synthetic resources, deterministic failures, correlated telemetry, safe recovery and exports. No live infrastructure access.
- **Connected infrastructure (future):** opt-in, read-only first, separately authenticated and authorized. Mutations require a later security review and explicit approvals.

### Delivery sequence

- [ ] P0: [Simulation fidelity, concurrent failures and exports (#31)](https://github.com/mergemaven11/OpsForge/issues/31).
- [ ] P1: [Kubernetes simulation inventory and topology (#33)](https://github.com/mergemaven11/OpsForge/issues/33).
- [ ] P1: [Kubernetes failure scenarios and recovery (#34)](https://github.com/mergemaven11/OpsForge/issues/34).
- [ ] P1: [Docker simulation management (#35)](https://github.com/mergemaven11/OpsForge/issues/35).
- [ ] P2: [Kubernetes and Docker guided labs and exports (#36)](https://github.com/mergemaven11/OpsForge/issues/36).
- [ ] P3: [Connected Docker read-only integration (#37)](https://github.com/mergemaven11/OpsForge/issues/37).
- [ ] P4: [Connected Kubernetes read-only integration (#38)](https://github.com/mergemaven11/OpsForge/issues/38).
- [ ] P5: [Multi-cluster and environment management (#39)](https://github.com/mergemaven11/OpsForge/issues/39).
- [ ] P6: [Authorized infrastructure actions and enterprise controls (#40)](https://github.com/mergemaven11/OpsForge/issues/40).

Connected mode is gated on isolation, RBAC, audit, credential handling and disposable integration tests. No paid resources or production connections are authorized by this roadmap.

## Definition of done

Each milestone requires implementation, tests, documentation, passing applicable CI, review and merge. Do not mark planned features complete without evidence. Do not provision paid infrastructure without approval.
