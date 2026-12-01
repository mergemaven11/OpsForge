# OpsForge — Cloud Reliability & Incident Intelligence

OpsForge is a portfolio app for exploring an isolated, deterministic cloud-reliability simulation, from injected failure through evidence-backed diagnosis and simulated recovery.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm --filter @workspace/opsforge run dev` — run the OpsForge web app
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/opsforge/src/` — React interface and pages
- `artifacts/api-server/src/routes/opsforge.ts` — simulation API
- `artifacts/api-server/src/lib/opsforge-simulation.ts` — deterministic failure, diagnosis, and recovery rules
- `lib/api-spec/openapi.yaml` — source API contract; generated hooks and validation schemas live under `lib/api-client-react/` and `lib/api-zod/`
- `lib/db/src/schema/opsforge-sessions.ts` — PostgreSQL persistence for recruiter simulation sessions

## Architecture decisions

- Recruiter demo state is stored in PostgreSQL and isolated by an opaque, signed, HTTP-only browser cookie plus environment.
- Simulation controls use fixed failure types and remediation action IDs; user input is never executed as a shell command or sent to a cloud provider.
- Root-cause output uses recorded simulator events and telemetry only. The displayed confidence is a deterministic rule-match score, not a statistical probability.
- Clerk sign-in and sign-up are available, but the recruiter demo is public and this first slice does not implement application RBAC or admin controls.
- This workspace uses the existing TypeScript/Express/Drizzle stack rather than the Python/FastAPI stack in the original brief.

## Product

The first complete workflow supports injecting a failure, detecting and acknowledging an incident, reviewing correlated evidence and a ranked root-cause hypothesis, running a dry-run or explicitly confirmed simulated remediation, and verifying recovery. The command center, containers, logs, incident history, illustrative reliability metrics, runbook catalog, and architecture/trust-boundary pages read from the same session-scoped simulation state. Incident postmortems and filtered logs can be downloaded. WebSocket streaming, an interactive React Flow topology, editable/versioned runbooks, application RBAC, CI, and Docker deployment are not implemented in this first slice.

## User preferences

The recruiter demo must clearly identify synthetic data and must not connect to or change real infrastructure.

## Gotchas

Regenerate API helpers with `pnpm --filter @workspace/api-spec run codegen` after changing `lib/api-spec/openapi.yaml`.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
