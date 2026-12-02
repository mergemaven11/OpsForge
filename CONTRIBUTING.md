# Contributing to OpsForge

Thanks for helping develop the OpsForge cloud reliability and incident intelligence **simulator**. The project is a public engineering portfolio, not a production incident response service.

## Before starting

1. Read [README.md](README.md), [ROADMAP.md](ROADMAP.md) and [the issue tracker](https://github.com/mergemaven11/OpsForge/issues).
2. Open or claim a focused issue and describe the acceptance criteria.
3. Branch from `main` with a descriptive name (for example `feat/incident-timeline`, `fix/session-isolation` or `docs/api-quickstart`).
4. Avoid unrelated refactors and avoid spending money or provisioning paid resources without approval.

## Local setup

Use Node.js 24, pnpm and disposable PostgreSQL when backend work needs a database. Follow the detailed instructions in [README.md](README.md). Install with:

```bash
pnpm install --frozen-lockfile
```

Never push `.env` secrets or real customer data. Do not disable the pnpm workspace supply-chain age policy. Keep all simulated remediations allowlisted and non-destructive.

## Repository layout

- `artifacts/opsforge` — React/Vite app and public documentation route
- `artifacts/api-server` — Express API and deterministic simulation engine
- `lib/api-spec` — OpenAPI contract
- `lib/api-client-react`, `lib/api-zod` — generated API bindings
- `lib/db` — database schema and persistence
- `scripts` — tooling and deployment helpers
- `.github` — review templates and CI workflows

## Before opening a PR

Run applicable checks and paste **actual results** into the PR:

```bash
node scripts/check-docs.mjs
pnpm run typecheck
PORT=5173 BASE_PATH=/ pnpm run build
```

Run any relevant tests for the files changed and verify API contract/codegen consistency if changing endpoints. Not all planned checks are implemented yet; state gaps rather than inventing evidence. Write tests for both success and failure paths. For UI changes, test keyboard access and mobile layouts.

## Pull request process

- Link to the issue and explain the user-visible impact.
- Use the PR template, document verification and disclose limitations.
- Keep changes reviewable and request review before merge.
- Do not close an issue until its full acceptance criteria are verified.
- Never imply the simulator controls actual cloud or customer infrastructure.

## Reporting security concerns

Do not publish credentials, personal data, exploit details or sensitive vulnerability reproductions in public issues. Contact the maintainer through an appropriate private channel. See [SECURITY.md](SECURITY.md).
