# Built from the repo root, so it can read the workspace's pnpm-workspace.yaml:
#
#   docker build -f apps/api/Dockerfile -t stocks-api .
#
# The lockfile records the workspace's overrides, and pnpm refuses a frozen install when the config it sees doesn't have them.
FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY pnpm-workspace.yaml apps/api/package.json apps/api/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/api/tsconfig.json apps/api/tsconfig.build.json apps/api/nest-cli.json ./
COPY apps/api/src ./src
RUN pnpm build

FROM base AS production
ENV NODE_ENV=production
COPY pnpm-workspace.yaml apps/api/package.json apps/api/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod
COPY --from=build /app/dist ./dist
# Where market data is saved. A volume mounted here keeps it through a deploy, and is node's to write to because the folder already is.
RUN mkdir market-cache && chown node:node market-cache
ENV MARKET_CACHE_DIR=/app/market-cache
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]
