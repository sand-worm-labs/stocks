# syntax=docker/dockerfile:1.7
#
# One image recipe for the Node apps (web, mcp, agent, gas-keeper, market-maker). Build it from the repo
# root and pick the app with APP_DIR:
#
#   docker build -f deployment/docker/app.Dockerfile --build-arg APP_DIR=apps/web -t stocks-web .
#
# Each app is installed on its own from its own lockfile, as apps/api/Dockerfile
# does. The lockfiles record the workspace's overrides, which live only in
# pnpm-workspace.yaml, so it is copied in: without it pnpm refuses a frozen
# install. NEXT_PUBLIC_* values are baked in at build time. The api has its own
# Dockerfile.
ARG NODE_VERSION=22.14.0
FROM node:${NODE_VERSION}-slim
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    NEXT_TELEMETRY_DISABLED=1
# The version the repo pins (root package.json, packageManager); left unpinned,
# corepack fetches the newest, which may not run here
ARG PNPM_VERSION=10.33.0
RUN corepack enable && corepack prepare "pnpm@${PNPM_VERSION}" --activate

ARG APP_DIR
RUN test -n "${APP_DIR}" || (echo "Set --build-arg APP_DIR=apps/<dir>" && exit 1)
WORKDIR /app
# Install from the manifests alone, so a code change reuses this layer
COPY pnpm-workspace.yaml ${APP_DIR}/package.json ${APP_DIR}/pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile

COPY ${APP_DIR} ./
ARG NEXT_PUBLIC_DYNAMIC_ENVIRONMENT_ID
ARG NEXT_PUBLIC_WEB_APP_URL
ARG NEXT_PUBLIC_LANDING_URL
ARG NEXT_PUBLIC_CASH_FAUCET_ADDRESS
# Where the web's /api/* rewrites send requests. Next.js fixes rewrites when it
# builds, so the value set when the container runs is never read: without this
# the image keeps next.config's localhost:4000, which inside the container is
# nothing. api:4000 is the api service on the stack's network.
ARG STOCKS_API_URL=http://api:4000
# Build when the app has a build script (web); mcp, agent, gas-keeper and market-maker run TypeScript through tsx
RUN env | grep -E '^NEXT_PUBLIC_[A-Z0-9_]*=.' > .env.production || true; \
    if node -e "process.exit(require('./package.json').scripts?.build ? 0 : 1)"; then \
      NODE_OPTIONS=--max-old-space-size=6144 pnpm build; \
    fi

ENV NODE_ENV=production
RUN chown -R node:node /app
USER node
