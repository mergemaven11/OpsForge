# Development

## Requirements

- Node.js 24
- pnpm
- PostgreSQL for API integration and persistence work
- Optional Clerk configuration depending on environment

## Install

```bash
git clone https://github.com/mergemaven11/OpsForge.git
cd OpsForge
pnpm install --frozen-lockfile
```

Keep `DATABASE_URL` and `SESSION_SECRET` outside version control. Initialize **only a disposable database** with `pnpm --filter @workspace/db run push`. From the repository root start separate terminals:

```bash
PORT=5000 pnpm --filter @workspace/api-server run dev
PORT=5173 BASE_PATH=/ pnpm --filter @workspace/opsforge run dev
```

Outside managed Replit routing, configure a same-origin reverse proxy forwarding `/api` to the API. Do not assume the Vite app proxies it.

## Check changes

```bash
node scripts/check-docs.mjs
pnpm run typecheck
PORT=5173 BASE_PATH=/ pnpm run build
```

Tests and additional workflows are tracked in the [roadmap](../ROADMAP.md). Never report unexecuted commands as passing.
