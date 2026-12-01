FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN npm install --global pnpm@10.34.9
COPY . .
RUN CI=true pnpm --filter @workspace/api-server... install --frozen-lockfile
RUN pnpm --filter @workspace/api-server run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=5000
COPY --from=build --chown=node:node /app/artifacts/api-server/dist/ ./dist/
USER node
EXPOSE 5000
CMD ["node", "--enable-source-maps", "dist/index.mjs"]
