# Troubleshooting

## Docs load but simulator reports unavailable

The public documentation is independent of the simulation API. Check whether the frontend was deployed without `OPSFORGE_API_ORIGIN`, whether the API is reachable through HTTPS, and whether `/api/healthz` succeeds. An isolated static demo may operate differently from a PostgreSQL-backed session.

## State changes do not survive refresh

Confirm Netlify's `/api` redirect points to the live API and that the API has a persistent `DATABASE_URL` and `SESSION_SECRET`. Test a private window to confirm that separate sessions do **not** share incidents.

## No supported remediation

Only allowlisted simulated actions are available. Read the incident investigation and choose an action returned by the API; OpsForge deliberately does not execute arbitrary host commands.

## Build fails

Use Node.js 24, pnpm and a frozen lockfile install. Run `pnpm run typecheck` and `PORT=5173 BASE_PATH=/ pnpm run build` and share the first meaningful error in a sanitized issue.

## Links fail in documentation

Run `node scripts/check-docs.mjs`; local file paths and Markdown heading anchors are verified offline.

See [Contributing](../CONTRIBUTING.md) for issue reports.
