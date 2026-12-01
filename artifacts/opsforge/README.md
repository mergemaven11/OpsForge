# OpsForge

OpsForge is an interactive portfolio demonstration of incident response and reliability engineering. It provides a deterministic simulation—not a connection to real cloud, Kubernetes, or production systems.

## First workflow

1. Open the recruiter demo and choose a simulated environment.
2. Inject one of the supported failure scenarios.
3. Open the detected incident to inspect event evidence and the deterministic root-cause rule.
4. Acknowledge the incident, optionally run a dry-run, then confirm the simulated remediation.
5. Review the returned health state. Reset the environment to start over.

The API rejects a second failure while an incident is unresolved. Remediation uses an allowlisted action ID and never runs a command supplied by the browser.

## Persistence and isolation

Each browser receives an opaque signed, HTTP-only demo-session cookie. PostgreSQL stores one simulation snapshot per session and environment. A separate browser session cannot inspect or mutate another session's simulation through the API. Reset restores the selected environment's healthy baseline; it does not delete database records.

All metrics, services, containers, logs, incidents, evidence, and recovery results are simulated. No cloud credentials or external service keys are used by the simulation.

On static hosts, the public demo falls back to the same simulation engine in the browser when the API is unavailable. State is isolated by environment within the current page and resets on reload. A responding API continues to provide PostgreSQL-backed session persistence.

## API surface

The source contract is `lib/api-spec/openapi.yaml`; regenerate the React Query client and server Zod validators after edits with:

```sh
pnpm --filter @workspace/api-spec run codegen
```

Implemented simulation endpoints:

- `GET /api/opsforge/demo/state?environment=production`
- `POST /api/opsforge/demo/failures`
- `GET /api/opsforge/incidents/{incidentId}/investigation`
- `POST /api/opsforge/incidents/{incidentId}/acknowledge`
- `POST /api/opsforge/incidents/{incidentId}/remediate`
- `POST /api/opsforge/demo/reset`

## Current implementation boundary

This repository's application stack is React/Vite, TypeScript, Express, Drizzle, and PostgreSQL. It does not use Python/FastAPI, SQLAlchemy, or Alembic. The first slice also does not include WebSocket streaming, interactive React Flow topology, runbook CRUD/versioning, application-level role-based access controls, GitHub Actions, or Docker Compose. Incident postmortems and filtered log results can be downloaded as local files. The interface labels available simulation data and does not present omitted capabilities as live operations.

## Development checks

Run the workspace typecheck:

```sh
pnpm run typecheck
```

The managed `artifacts/opsforge: web` and `artifacts/api-server: API Server` workflows supply their runtime ports and preview routing.
