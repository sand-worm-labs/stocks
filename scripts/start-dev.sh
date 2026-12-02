#!/usr/bin/env bash
# Starts everything Sandworm Stocks needs in one go: the database (Docker, nothing else), then the API, the web app, the MCP server, the agent and the
# realtime server, all run on this machine. The API used to run in Docker too; that built an image and kept a second Node in a VM.
# Run it from anywhere: ./scripts/start-dev.sh   (or: pnpm dev)
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

WEB_PORT=3001
API_PORT=4000
CLEAN_VOLUMES=false
ONLY_APPS=false
CLEAN_CACHE=false

usage() {
  cat <<USAGE
Usage: $0 [--only] [--clean-volumes] [--clean-cache]

Starts the database (Docker), then the API, web app, MCP server, agent and realtime server on this machine.

  --only           skip Docker: the database is already running on :5433
  --clean-volumes  throw the local database away first (alias --nuke); the API makes the tables again when it starts
  --clean-cache    delete the web app's build cache (apps/web/.next) first. Use it when Next's Turbopack panics with
                   "inner_of_uppers_lost_follower ... don't exist as upper or follower edges": its saved task graph is corrupt
USAGE
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --only) ONLY_APPS=true; shift ;;
    --clean-volumes|--nuke) CLEAN_VOLUMES=true; shift ;;
    --clean-cache) CLEAN_CACHE=true; shift ;;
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

# Turbopack keeps its task graph on disk. After a crash or a killed server it can be left half-written, and the next run then panics with
# "inner_of_uppers_lost_follower ... don't exist as upper or follower edges". Deleting the folder is the whole fix; the next start rebuilds it.
if [ "$CLEAN_CACHE" = true ]; then
  echo "▶ Deleting the web build cache..."
  rm -rf apps/web/.next
fi

# ─── DEPENDENCIES ────────────────────────────────────────────────────────────
echo "▶ Checking node_modules..."
for dir in . apps/web apps/api apps/mcp apps/agent; do
  [ -d "$dir/node_modules" ] || { echo "  Installing $dir..."; pnpm --dir "$dir" install; }
done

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
# The API is given what the container was: the web app's settings (above all the same AUTH_SECRET: both read the sign-in cookie), then these,
# which win over them. It makes the tables itself when it starts.
API_COMMAND='set -a; [ -f .env ] && . ./.env; . apps/web/.env.local; set +a
export DATABASE_URL=postgresql://stocks:stocks@localhost:5433/stocks
export STOCKS_API_KEY="${STOCKS_API_KEY:-local-development-key}"
export REALTIME_WS_URL="${REALTIME_WS_URL:-ws://localhost:3002}"
export AGENT_APP_URL="${AGENT_APP_URL:-http://localhost:4200}"
pnpm --dir apps/api start:dev'

echo "▶ Starting the API (:$API_PORT), web (:$WEB_PORT), MCP, agent and realtime... (Ctrl+C stops them; 'pnpm stop' stops the database)"
exec pnpm exec concurrently \
  --names api,web,mcp,agent,realtime \
  --prefix-colors blue,cyan,magenta,green,yellow \
  --kill-signal SIGTERM \
  --kill-others \
  "$API_COMMAND" \
  "pnpm --dir apps/web dev" \
  "pnpm --dir apps/mcp dev" \
  "while true; do pnpm --dir apps/agent dev; echo 'The agent stopped; starting it again'; sleep 2; done" \
  "pnpm --dir apps/web realtime"
