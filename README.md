# OpsForge

**Cloud Reliability & Incident Intelligence Platform**

> **OpsForge Public Beta — Full app coming soon.** OpsForge is an public beta of the larger application we're building. We wanted to share its magic now: you can explore the available simulated incident response features today, while additional capabilities are still being built and verified.

[Roadmap](ROADMAP.md) · [Documentation](docs/README.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Issues](https://github.com/mergemaven11/OpsForge/issues)

An interactive engineering portfolio demonstrating infrastructure diagnostics, incident response, evidence-based root-cause analysis and simulated recovery. Explore realistic failure scenarios without accessing or modifying real infrastructure.

![OpsForge landing page](screenshots/opsforge-home.jpg)

![OpsForge incident workspace](screenshots/opsforge-workspace.jpg)

## Recruiter walkthrough

1. Open the public recruiter demo and select an environment.
2. Inject a supported infrastructure failure.
3. Inspect the detected incident, correlated logs, metrics and ranked diagnostic hypotheses.
4. Acknowledge the incident and preview a remediation with a dry run.
5. Confirm the simulated remediation and inspect recovery.
6. Download an incident postmortem or reset the environment.

## Engineering capabilities

| Area | Implementation |
| --- | --- |
| Infrastructure diagnostics | Simulated service health, container status, metrics and logs |
| Incident management | Failure injection, incident acknowledgment, investigation and resolution |
| Root-cause analysis | Deterministic diagnostic rules backed by recorded simulation evidence |
| Remediation | Allowlisted actions, dry-run and simulated execution |
| Reliability | Illustrative availability, latency and error-budget views |
| Persistence | PostgreSQL snapshots scoped to session and environment |
| Concurrency | Transactional state updates with row locking |
| API contracts | OpenAPI, generated React Query client and Zod validation |
| Reporting | Downloadable postmortems and filtered logs |

## Technology stack

React, TypeScript, Vite, Node.js 24, Express 5, PostgreSQL, Drizzle ORM, Zod, Orval, Recharts, Clerk and pnpm workspaces.

## Architecture

```mermaid
flowchart LR
    U[Recruiter browser] --> F[React / Vite]
    F --> C[Generated API client]
    C --> A[Express API]
    A --> V[Session and validation]
    V --> S[Deterministic simulation engine]
    S --> D[(PostgreSQL)]
    O[OpenAPI contract] --> C
    O --> V
```

The API scopes each simulation to a signed HTTP-only browser cookie and selected environment. State transitions run inside database transactions. Diagnostic confidence is a rule-match score, not a statistical probability.

## Repository structure

| Path | Responsibility |
| --- | --- |
| `artifacts/opsforge` | React application |
| `artifacts/api-server` | Express API and simulation engine |
| `lib/api-spec` | OpenAPI source contract |
| `lib/api-client-react` | Generated client and query hooks |
| `lib/api-zod` | Generated validation schemas |
| `lib/db` | PostgreSQL schema and Drizzle access |
| `screenshots` | Application previews |

## Development

Prerequisites: Node.js 24, pnpm, PostgreSQL and the Clerk configuration required by the current frontend. Replit supplies managed ports and routing for its workflows.

```bash
git clone https://github.com/mergemaven11/OpsForge.git
cd OpsForge
pnpm install --frozen-lockfile
```

Configure `DATABASE_URL`, `SESSION_SECRET` (a strong random secret), Clerk configuration and the runtime `PORT` and `BASE_PATH` values. Keep credentials outside version control. Initialize the schema against a disposable development database only:

```bash
pnpm --filter @workspace/db run push
```

Start the API and web workflows in separate terminals or use the managed Replit workflows:

```bash
PORT=5000 pnpm --filter @workspace/api-server run dev
PORT=5173 BASE_PATH=/ pnpm --filter @workspace/opsforge run dev
```

Outside Replit, configure a same-origin reverse proxy for `/api` to the API server. The original Vite configuration does not provide this routing automatically.

## Deploy the public site

The Netlify frontend can use the Express API over HTTPS. The API persists each browser's simulation in PostgreSQL.

1. Provision a PostgreSQL database for OpsForge. Run `DATABASE_URL=... pnpm --filter @workspace/db run push` from the repository root to initialize a new, empty database. Keep the connection string in the hosting provider's secret settings.
2. Deploy the API to a container host. Build with the repository root as the Docker context and `artifacts/api-server/Dockerfile` as the Dockerfile. Set `DATABASE_URL` and a stable `SESSION_SECRET` shared by all replicas. Generate the secret with `openssl rand -hex 32` and store it in the API host's secret settings. Put the container behind HTTPS and expose its configured `PORT` (5000 by default). Use `/api/healthz` for the process health check.
3. In Netlify, use the root `netlify.toml` and set `OPSFORGE_API_ORIGIN` to the API's HTTPS origin, such as `https://api.example.com`. Redeploy the site. The build puts the API rule ahead of the SPA rule, which keeps requests and session cookies on the Netlify site's origin. Leave `OPSFORGE_API_ORIGIN` unset for static-only deployments.
4. Check that `/api/opsforge/demo/state?environment=production` on the **Netlify site** returns JSON and issues a secure session cookie. Inject an incident, reload, and confirm it persists. Open a private browser window and verify the incident is absent there.

## Verification

```bash
pnpm run typecheck
pnpm --filter @workspace/api-spec run codegen
PORT=5173 BASE_PATH=/ pnpm run build
```

These are verification commands, not a claim that CI or end-to-end tests have passed.

## API

| Method | Endpoint |
| --- | --- |
| GET | /api/opsforge/demo/state?environment=production |
| POST | /api/opsforge/demo/failures |
| GET | /api/opsforge/incidents/{incidentId}/investigation |
| POST | /api/opsforge/incidents/{incidentId}/acknowledge |
| POST | /api/opsforge/incidents/{incidentId}/remediate |
| POST | /api/opsforge/demo/reset |

See [OpenAPI contract](lib/api-spec/openapi.yaml) and [application documentation](artifacts/opsforge/README.md).

## Security and scope

All infrastructure, metrics, incidents and recovery outcomes are synthetic. The simulator never executes arbitrary user-supplied shell commands or modifies cloud resources. The recruiter demo is public; Clerk authentication does not currently provide application-level RBAC. Do not use this project as a production monitoring or remediation system.

## Roadmap

- Automated simulation, integration and browser tests with GitHub Actions.
- Portable Docker deployment and reproducible database migrations.
- WebSocket telemetry streaming and interactive service dependency topology.
- Editable, versioned runbooks and application-level access controls.
- Further session abuse prevention, retention and operational hardening.

## Author

Built as an engineering portfolio project by [Tobias Scott](https://github.com/mergemaven11), showcasing software engineering, container diagnostics, cloud support and reliability engineering.

## Platform direction

OpsForge Public Beta is a synthetic incident intelligence simulator today. The [roadmap](ROADMAP.md) expands toward Docker and Kubernetes inventory, troubleshooting labs, correlated observability, exports and future opt-in connected infrastructure management. Connected mode will be read-only first, separately authorized, and is not available in the public beta.
