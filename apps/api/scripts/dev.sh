#!/usr/bin/env bash
# Runs the API on this machine, given what the Docker container used to be given: the web app's settings (above all the same AUTH_SECRET: both
# read the sign-in cookie), then this app's own .env, then these, which win over them. It makes the tables itself when it starts.
# With a command (`dev.sh node dist/main.js`) it runs that with the same settings; without one, it watches the source.
set -euo pipefail
cd "$(dirname "$0")/.."

set -a
[ -f ../../.env ] && . ../../.env
. ../web/.env.local
[ -f .env ] && . ./.env
set +a

export DATABASE_URL="${DATABASE_URL_LOCAL:-postgresql://stocks:stocks@localhost:5433/stocks}"
export STOCKS_API_KEY="${STOCKS_API_KEY:-local-development-key}"
export REALTIME_WS_URL="${REALTIME_WS_URL:-ws://localhost:3002}"
export AGENT_APP_URL="${AGENT_APP_URL:-http://localhost:4200}"

[ $# -eq 0 ] || exec "$@"
exec nest start --watch
