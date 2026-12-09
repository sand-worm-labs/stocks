#!/usr/bin/env bash
# Starts everything Sandworm Stocks needs in one go: the database (Docker, nothing else), then the API, the web app, the MCP server, the agent and the
# realtime server, all run on this machine. The API used to run in Docker too; that built an image and kept a second Node in a VM.
# Run it from anywhere: ./scripts/start-dev.sh   (or: pnpm dev)
# With --built it runs what `pnpm build` made instead, which is much faster to use but does not follow changes (or: pnpm start)
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

WEB_PORT=3001
API_PORT=4000
CLEAN_VOLUMES=false
ONLY_APPS=false
CLEAN_CACHE=false
LITE=false
BUILT=false

usage() {
  cat <<USAGE
Usage: $0 [--only] [--clean-volumes] [--clean-cache] [--lite] [--built]

Starts the database (Docker), then the API, web app, MCP server, agent and realtime server on this machine.

  --only           skip Docker: the database is already running on :5433
  --clean-volumes  throw the local database away first (alias --nuke); the API makes the tables again when it starts
  --clean-cache    delete the web app's build folder (apps/web/.next) first, for stale or broken build output
  --lite           start only the API, web app and MCP server, to save memory: no agent or realtime server (no chat, no live prices)
  --built          run what `pnpm build` made, not the dev servers: faster, and a change needs another build
USAGE
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --only) ONLY_APPS=true; shift ;;
    --clean-volumes|--nuke) CLEAN_VOLUMES=true; shift ;;
    --clean-cache) CLEAN_CACHE=true; shift ;;
    --lite) LITE=true; shift ;;
    --built) BUILT=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown flag: $1"; usage; exit 1 ;;
  esac
done

fail() { echo "✗ $1" >&2; exit 1; }

# ─── CHECKS ──────────────────────────────────────────────────────────────────
echo "▶ Checking the machine..."
command -v pnpm > /dev/null || fail "pnpm is not installed"
if [ "$ONLY_APPS" = false ]; then
  command -v docker > /dev/null || fail "Docker is not installed"
  docker info > /dev/null 2>&1 || fail "Docker is not running. Start Docker (or OrbStack) and run this again"
fi

# Next reads this file; without the API address and key it cannot reach the API.
ENV_FILE="apps/web/.env.local"
if [ ! -f "$ENV_FILE" ]; then
  cp apps/web/.env.example "$ENV_FILE"
  echo "  Made $ENV_FILE from .env.example. Fill in the values it needs, then run this again"
  exit 1
fi
for name in STOCKS_API_URL STOCKS_API_KEY; do
  grep -qE "^$name=.+" "$ENV_FILE" || fail "$name is not set in $ENV_FILE (locally: STOCKS_API_URL=http://localhost:$API_PORT, STOCKS_API_KEY=local-development-key)"
done

# A port that is taken means an old dev server is still running; starting a second one only fails halfway.
if lsof -iTCP:"$WEB_PORT" -sTCP:LISTEN -n -P > /dev/null 2>&1; then
  fail "Port $WEB_PORT is taken. Stop the old web dev server (lsof -iTCP:$WEB_PORT -sTCP:LISTEN) and run this again"
fi

# Next keeps what it has compiled in this folder, so deleting it makes the next start compile everything again. Only for when it has gone wrong.
if [ "$CLEAN_CACHE" = true ]; then
  [ "$BUILT" = false ] || fail "--clean-cache would delete the build that --built runs"
  echo "▶ Deleting the web build cache..."
  rm -rf apps/web/.next
fi

# ─── DEPENDENCIES ────────────────────────────────────────────────────────────
echo "▶ Checking node_modules..."
# The apps are one pnpm workspace (pnpm-workspace.yaml), so one install at the top gives every app its packages
for dir in . apps/web apps/api apps/mcp apps/agent apps/gas-keeper; do
  [ -d "$dir/node_modules" ] || { echo "  Installing..."; pnpm install; break; }
done

# Only the web app and the API are built; the others run from their source
if [ "$BUILT" = true ]; then
  [ -f apps/web/.next/BUILD_ID ] && [ -f apps/api/dist/main.js ] || fail "Nothing is built yet. Run pnpm build first"
fi

# ─── DATABASE ────────────────────────────────────────────────────────────────
if [ "$ONLY_APPS" = false ]; then
  if [ "$CLEAN_VOLUMES" = true ]; then
    echo "▶ Throwing the local database away..."
    docker compose down -v
  fi

  echo "▶ Starting the database (Docker)..."
  # An API container left from before would hold the API's port, so it is stopped. --wait returns once the database answers.
  docker compose stop api > /dev/null 2>&1 || true
  docker compose up -d --wait db
fi

if lsof -iTCP:"$API_PORT" -sTCP:LISTEN -n -P > /dev/null 2>&1; then
  fail "Port $API_PORT is taken. Stop what is on it (lsof -iTCP:$API_PORT -sTCP:LISTEN) and run this again"
fi

# ─── THE APPS ────────────────────────────────────────────────────────────────
# Turborepo runs each app's `dev` (`serve` with --built: the API, web, MCP server and agent) and the realtime server, in one terminal with a list of what is running.
# What the API is given is set in apps/api/scripts/dev.sh.
TASK=dev
[ "$BUILT" = false ] || TASK=serve

if [ "$LITE" = true ]; then
  echo "▶ Starting the API (:$API_PORT), web (:$WEB_PORT) and MCP only..."
  exec pnpm exec turbo run "$TASK" --filter=@sandworm/stocks-api --filter=@sandworm/stocks-web --filter=@sandworm/stocks-mcp
fi

echo "▶ Starting the API (:$API_PORT), web (:$WEB_PORT), MCP, agent and realtime... (Ctrl+C stops them; 'pnpm stop' stops the database)"
exec pnpm exec turbo run "$TASK" realtime
