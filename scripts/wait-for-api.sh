#!/usr/bin/env bash
# Waits until the Stocks API answers, so what starts after it (the web app, the realtime server, the MCP server, the agent) doesn't ask it while it is
# still compiling and making its tables. After 90 seconds it carries on regardless: an app started on its own, without the API, still starts.
URL="${STOCKS_API_URL:-http://localhost:4000}/health"

for _ in $(seq 1 90); do
  curl -fsS -m 2 "$URL" > /dev/null 2>&1 && exit 0
  [ -n "${WAITED:-}" ] || { echo "Waiting for the API at $URL..."; WAITED=1; }
  sleep 1
done

echo "The API did not answer at $URL in 90 seconds; starting anyway"
