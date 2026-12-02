# Deployment

The repository has a Netlify frontend configuration and an Express backend container Dockerfile. Deployment is **not** considered verified solely because a merge succeeds.

## Deployment architecture

1. Build and host the frontend with the root `netlify.toml`.
2. Deploy the API from `artifacts/api-server/Dockerfile` with the repository root as Docker build context.
3. Configure PostgreSQL connection and persistent `SESSION_SECRET` in the API host's secret settings.
4. Configure `OPSFORGE_API_ORIGIN` on Netlify to the API HTTPS origin, then redeploy. The Netlify API proxy rule should take precedence over the SPA fallback.
5. Verify `/api/healthz` at the API, then request `/api/opsforge/demo/state?environment=production` through the Netlify domain.

## Smoke test

Run a synthetic incident end to end: inject → investigate → acknowledge → dry run → simulated recovery → reload → reset. Check that a separate private browser session has isolated state. Do not use production customer data.

## Rollback

If a release breaks core paths, redeploy the previous known-good frontend and API artifacts and verify database schema compatibility before any rollback. Tested migration-based rollback and automation are future work.

See [README deployment instructions](../README.md#deploy-the-public-site).
