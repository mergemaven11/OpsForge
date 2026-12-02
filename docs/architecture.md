# Architecture

OpsForge separates a React/Vite UI (`artifacts/opsforge`) from an Express 5 backend (`artifacts/api-server`). The API contracts live in [OpenAPI](../lib/api-spec/openapi.yaml); generated bindings live under `lib/api-client-react` and `lib/api-zod`. PostgreSQL and Drizzle store session-scoped snapshots.

```mermaid
flowchart LR
 Browser[Browser] --> UI[React / Vite]
 UI --> Client[Generated API client]
 Client --> API[Express API]
 API --> Session[Signed session cookie]
 Session --> Engine[Deterministic simulation]
 Engine --> DB[(PostgreSQL)]
 Spec[OpenAPI contract] --> Client
```

## Isolation and safety

The API scopes simulation changes by browser session and selected environment. Supported failure injections, dry runs, and recoveries operate only on synthetic state; no arbitrary shell commands or cloud provider actions are exposed. A static frontend fallback may not have server persistence. Authentication and application-level RBAC are separate; RBAC is planned.

## More detail

See [README architecture and repository structure](../README.md#architecture) and [the planned milestones](../ROADMAP.md).
